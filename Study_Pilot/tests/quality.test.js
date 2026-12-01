import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';

describe('priekšmets pēc jautājuma (AI avoti)', () => {
  let detectSubject, buildTsQuery;
  beforeAll(async () => { ({ detectSubject, buildTsQuery } = await import('../src/server/ai')); });

  it('atpazīst matemātikas jautājumus pēc vārdiem un pieraksta', () => {
    for (const q of ['Kā atrisināt kvadrātvienādojumu?', 'Aprēķini trijstūra laukumu', 'Cik ir $x^2 - 4$?', 'x = 5, kas ir y?', 'Nesaprotu varbūtību']) {
      expect(detectSubject(q), q).toBe('matemātika');
    }
  });

  it('atpazīst latviešu un angļu valodu; nosaukts priekšmets ir svarīgāks par atslēgvārdiem', () => {
    expect(detectSubject('Kur jāliek komats šajā teikumā?')).toBe('latviešu valoda');
    expect(detectSubject('Kad lieto present perfect?')).toBe('angļu valoda');
    expect(detectSubject('Kā angļu valodā veidot teikumu?')).toBe('angļu valoda');
    expect(detectSubject('2024. g. 12. kl. matemātika, 3.1. uzdevums: Dots teikums')).toBe('matemātika');
  });

  it('neskaidrā gadījumā priekšmetu neuzmin', () => {
    expect(detectSubject('Kas ir fotosintēze?')).toBeNull();
    expect(detectSubject('Man ir eksāmens matemātikā un latviešu valodā')).toBeNull();
    expect(detectSubject('')).toBeNull();
  });

  it('viena vārda divas formas dod vienu meklēšanas terminu, un dolāru cenas nav formula', () => {
    expect(buildTsQuery('romānam romānu')).toBe('roma:*');
    expect(buildTsQuery('fotosintēze fotosintēzes').split(' | ')).toHaveLength(1);
    expect(detectSubject('It costs $5 or $10, how to say it?')).toBeNull();
    expect(detectSubject('Kas ir $x$?')).toBe('matemātika');
  });

  it('vispārīgie vārdi meklēšanā neskaitās', () => {
    expect(buildTsQuery('Dod man pirmo mājienu, kura atbilde ir pareiza?')).toBe('');
  });
});

describe('AI izmaksas pa modeļiem', () => {
  let aiCost;
  beforeAll(async () => { ({ aiCost } = await import('../src/server/ai')); });
  const rows = [
    { model: 'deepseek-chat', deep: false, tokens_in: '1000000', tokens_out: '500000' },
    { model: 'deepseek-v4-pro', deep: true, tokens_in: '1000000', tokens_out: '1000000' },
  ];

  it('katram modelim sava cena', () => {
    const r = aiCost(rows, { AI_PRICE_IN: '1', AI_PRICE_OUT: '2', AI_PRICE_DEEP_IN: '10', AI_PRICE_DEEP_OUT: '20' });
    expect(r.models.map((m) => m.cost)).toEqual([2, 30]);
    expect(r.total).toBe(32);
  });

  it('ja kādam modelim cenas nav, kopsummu nerāda', () => {
    const r = aiCost(rows, { AI_PRICE_IN: '1', AI_PRICE_OUT: '2' });
    expect(r.models.map((m) => m.cost)).toEqual([2, null]);
    expect(r.total).toBeNull();
    expect(aiCost([], {})).toEqual({ models: [], total: null });
  });
});

describe.skipIf(!hasDb)('F6 ar datubāzi', () => {
  const SUBJECT = 'it-avoti';
  let db, ai, exams, user;
  beforeAll(async () => {
    db = await import('../src/server/db');
    ai = await import('../src/server/ai');
    exams = await import('../src/server/exams');
    await exams.saveDoc(db.getPool(), {
      subject: SUBJECT, grade: 12, year: 2096, session: 'tests', title: 'Avotu tests',
      tasks: [{ number: '1.1', kind: 'open', answer: 'a', text: 'Zzkvarkbura un zzplumbonis laboratorijā' }],
    });
    // Savs matemātikas uzdevums, lai priekšmeta filtra tests strādātu arī datubāzē bez VIAA eksāmeniem (CI)
    await exams.saveDoc(db.getPool(), {
      subject: 'matemātika', grade: 12, year: 2096, session: 'it-tests', title: 'Avotu tests (matemātika)',
      tasks: [{ number: '1.1', kind: 'open', answer: 'a', text: 'Zzkvarkbura vienādojumā' }],
    });
    user = await mkUser(db, 'f6');
  });
  afterAll(async () => {
    await db.query("DELETE FROM exam_documents WHERE subject = $1 OR (year = 2096 AND session = 'it-tests')", [SUBJECT]);
    await cleanup(db);
    await db.getPool().end();
  });

  it('bez zināma priekšmeta ar vienu kopīgu vārdu avotam nepietiek, ar diviem pietiek', async () => {
    expect(await ai.findTasks('Zzkvarkbura qqneeksistejoss')).toEqual([]);
    const found = await ai.findTasks('Zzkvarkbura zzplumbonis');
    expect(found.map((t) => t.subject)).toEqual([SUBJECT]);
    expect(found[0].hits).toBe(2);
  });

  it('matemātikas jautājumam cita priekšmeta uzdevumus neatdod', async () => {
    const found = await ai.findTasks('Vienādojums ar zzkvarkbura un zzplumbonis');
    expect(found.some((t) => t.year === 2096)).toBe(true);
    expect(found.every((t) => t.subject === 'matemātika')).toBe(true);
  });

  it('releaseUsage dzēš nepabeigtu rezervāciju, bet ne jau ierakstītus tokenus', async () => {
    const pending = await ai.reserveUsage(user.id, 100000);
    await ai.releaseUsage(pending.id);
    const done = await ai.reserveUsage(user.id, 100000);
    await ai.finishUsage(done.id, 'deepseek-chat', { prompt_tokens: 10, completion_tokens: 5 });
    await ai.releaseUsage(done.id);
    const { rows } = await db.query('SELECT id, model FROM ai_usage WHERE user_id = $1', [user.id]);
    expect(rows.map((r) => r.model)).toEqual(['deepseek-chat']);
  });

  it('/api/health nerāda servera iekšējo informāciju', async () => {
    const health = (await import('../src/pages/api/health.js')).default;
    const res = mockRes();
    await health(mockReq({ method: 'GET' }), res);
    expect(res.body).toEqual({ ok: true, database: 'connected' });
  });
});
