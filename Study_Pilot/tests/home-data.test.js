import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';
import { monthGrid, shiftMonth, eventsByDay } from '../src/lib/calendar';
import { openSimulations, resumeItems } from '../src/lib/resume';
import { emptyClientData } from '../src/lib/emptyData';

describe('sākumlapas kalendārs', () => {
  it('mēneša tīkls sākas pirmdienā un zina garo februāri', () => {
    const feb = monthGrid('2028-02');
    expect(feb.days).toHaveLength(29);
    expect(feb.offset).toBe(1); // 2028-02-01 ir otrdiena
    expect(monthGrid('2027-02').days).toHaveLength(28);
  });

  it('mēneša maiņa pāriet gadu robežu', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });

  it('apvieno plānotāja termiņus un valsts eksāmenus', () => {
    const map = eventsByDay(
      [{ id: 't1', title: 'Kontroldarbs', type: 'Pārbaudes darbs', dueDate: '2027-05-10', status: 'completed' }, { id: 't2', title: 'MD', type: 'Mājasdarbs', dueDate: '2027-05-11' }],
      [{ subject: 'matemātika', grade: 9, date: '2027-05-10' }]
    );
    expect(map['2027-05-10'].map((e) => e.kind)).toEqual(['state', 'exam']);
    expect(map['2027-05-10'][1]).toMatchObject({ done: true, href: '/parbaudes?id=t1' });
    expect(map['2027-05-11'][0]).toMatchObject({ kind: 'task', href: '/planner' });
    expect(eventsByDay([], null)).toEqual({});
  });
});

const storage = (obj) => {
  const keys = Object.keys(obj);
  return { length: keys.length, key: (i) => keys[i], getItem: (k) => obj[k] };
};

describe('turpini, kur apstājies', () => {
  it('atrod tikai šī konta nesaglabātās simulācijas', () => {
    const s = storage({
      'sp-sim-u1-5': JSON.stringify({ startedAt: 100 }),
      'sp-sim-u1-6': JSON.stringify({ startedAt: 200, saved: true }),
      'sp-sim-u2-7': JSON.stringify({ startedAt: 300 }),
      'sp-sim-u1-8': 'bojāts',
    });
    expect(openSimulations('u1', s)).toEqual([{ docId: 5, startedAt: 100, submitted: false }]);
  });

  it('jaunam lietotājam nav ko turpināt', () => {
    expect(resumeItems({ data: emptyClientData(), today: '2026-12-01' })).toEqual([]);
  });

  it('kārto pēc laika, nepabeigtu simulāciju liek pirmo un rāda ne vairāk par trim', () => {
    const data = {
      ...emptyClientData(),
      aiQuizzes: [{ id: 'q1', title: 'Pabeigts', createdAt: '2026-11-30T10:00:00Z' }, { id: 'q2', title: 'Nepabeigts', createdAt: '2026-11-20T10:00:00Z' }],
      quizResults: [{ quizId: 'q1' }],
      chat: [{ sender: 'user', text: 'Kā rēķina atvasinājumu?', date: '2026-11-29T10:00:00Z' }, { sender: 'ai', text: '...', date: '2026-11-29T10:00:05Z' }],
      tasks: [{ id: 't', title: 'vēsture', type: 'Pārbaudes darbs', status: 'pending', dueDate: '2026-12-05', study: { generatedAt: '2026-11-25T10:00:00Z' } }],
    };
    const lastExam = { docId: 3, title: 'Matemātika 2024', at: '2026-11-28T10:00:00.000Z' };
    const items = resumeItems({ data, lastExam, sims: [{ docId: 9, startedAt: Date.parse('2026-11-01T00:00:00Z') }], today: '2026-12-01' });
    expect(items.map((i) => i.kind)).toEqual(['sim', 'chat', 'exam']);
    expect(items[0].href).toBe('/exams?sim=9');
    expect(items[2].href).toBe('/exams?doc=3');
    const all = resumeItems({ data, lastExam, today: '2026-12-01', limit: 10 });
    expect(all.find((i) => i.kind === 'quiz').title).toBe('Nepabeigts');
    expect(all.map((i) => i.kind)).toContain('test');
  });

  it('ja pēdējie mēģinājumi nāk no simulācijas, to tā arī nosauc; pagājušu pārbaudes darbu nerāda', () => {
    const at = '2026-11-28T10:00:00.000Z';
    const data = { ...emptyClientData(), simulations: [{ docId: 3, at }], tasks: [{ id: 't', title: 'x', type: 'Pārbaudes darbs', status: 'pending', dueDate: '2026-11-01', study: { generatedAt: at } }] };
    const items = resumeItems({ data, lastExam: { docId: 3, title: 'E', at }, today: '2026-12-01' });
    expect(items).toHaveLength(1);
    expect(items[0].detail).toBe('Pēdējā eksāmena simulācija');
  });
});

describe.skipIf(!hasDb)('GET /api/progress/last (PostgreSQL)', () => {
  const SUBJECT = 'it-last';
  let db, exams, handler, a, b, tokenA, tokenB, taskIds, docId;
  const get = async (cookie) => {
    const res = mockRes();
    await handler(mockReq({ method: 'GET', cookie }), res);
    return res;
  };

  beforeAll(async () => {
    db = await import('../src/server/db');
    exams = await import('../src/server/exams');
    handler = (await import('../src/pages/api/progress/last.js')).default;
    docId = await exams.saveDoc(db.getPool(), {
      subject: SUBJECT, grade: 12, year: 2097, session: 'tests', title: 'Pēdējā darbība',
      tasks: [{ number: '1.1', options: ['a', 'b'], answer: 'A', text: 'Pirmais' }],
    });
    taskIds = (await db.query('SELECT id FROM exam_tasks WHERE doc_id = $1', [docId])).rows.map((r) => r.id);
    a = await mkUser(db, 'last-a');
    b = await mkUser(db, 'last-b');
    tokenA = await db.createSession(a.id);
    tokenB = await db.createSession(b.id);
    await db.query('INSERT INTO exam_attempts (user_id, task_id, correct, at) VALUES ($1, $2, true, $3)', [a.id, taskIds[0], '2026-11-30T12:00:00Z']);
  });
  afterAll(async () => {
    await db.query('DELETE FROM exam_documents WHERE subject = $1', [SUBJECT]);
    await cleanup(db);
    await db.getPool().end();
  });

  it('atgriež tikai sava konta pēdējo eksāmenu, bez uzdevumu atbildēm', async () => {
    expect((await get(tokenA)).body).toEqual({ lastExam: { docId, title: 'Pēdējā darbība', at: '2026-11-30T12:00:00.000Z' } });
    expect((await get(tokenB)).body).toEqual({ lastExam: null });
  });

  it('bez pieslēgšanās neko neatdod', async () => {
    expect((await get(undefined)).statusCode).toBe(401);
  });
});
