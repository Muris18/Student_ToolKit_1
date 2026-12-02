import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';

// Eksāmena atbildes tikai pēc sāktas simulācijas un pietiekama laika (PostgreSQL).
const SUBJECT = 'it-simulacija';
const DOC = {
  subject: SUBJECT, grade: 12, year: 2095, session: 'tests', title: 'Simulācijas tests',
  tasks: [{ number: '1.1', options: ['viens', 'divi'], answer: 'B', points: 1, text: 'Kurš ir pareizs?' }],
};

describe.skipIf(!hasDb)('Simulācijas sākums un atbilžu atklāšana', () => {
  let db, start, grade, docId, a, b, tokenA, tokenB;
  const call = async (handler, cookie, body) => {
    const res = mockRes();
    await handler(mockReq({ method: 'POST', body, cookie, ip: `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }), res);
    return res;
  };
  const begin = (token, body = {}) => call(start, token, { docId, minutes: 0, fresh: true, ...body });
  const submit = (token) => call(grade, token, { docId, answers: {} });
  const row = async (u) => (await db.query('SELECT * FROM exam_sim_starts WHERE user_id = $1 AND doc_id = $2', [u.id, docId])).rows[0];
  const back = (u, minutes, col = 'started_at') => db.query(`UPDATE exam_sim_starts SET ${col} = now() - make_interval(mins => $3) WHERE user_id = $1 AND doc_id = $2`, [u.id, docId, minutes]);

  beforeAll(async () => {
    db = await import('../src/server/db');
    start = (await import('../src/pages/api/exams/sim-start.js')).default;
    grade = (await import('../src/pages/api/exams/grade.js')).default;
    docId = await (await import('../src/server/exams')).saveDoc(db.getPool(), DOC);
    a = await mkUser(db, 'sim-a');
    b = await mkUser(db, 'sim-b');
    tokenA = await db.createSession(a.id);
    tokenB = await db.createSession(b.id);
  });
  afterAll(async () => {
    await db.query('DELETE FROM exam_documents WHERE subject = $1', [SUBJECT]);
    await cleanup(db);
    await db.getPool().end();
  });

  it('bez sāktas simulācijas atbildes nedod', async () => {
    const r = await submit(tokenA);
    expect(r.statusCode).toBe(409);
    expect(r.body.code).toBe('SIM_NOT_STARTED');
    expect(r.body).not.toHaveProperty('tasks');
  });

  it('uzreiz pēc sākuma atbildes nedod, bet pēc 2 minūtēm dod', async () => {
    expect((await begin(tokenA)).statusCode).toBe(200);
    const early = await submit(tokenA);
    expect(early.statusCode).toBe(409);
    expect(early.body.code).toBe('SIM_TOO_EARLY');
    expect(early.body).not.toHaveProperty('tasks');
    await back(a, 3);
    const ok = await submit(tokenA);
    expect(ok.statusCode).toBe(200);
    expect(ok.body.tasks[0]).toMatchObject({ checkable: true, correctKeys: 'B' });
  });

  it('pēc iesniegšanas to pašu vērtējumu drīkst pieprasīt vēlreiz, bet ne pēc 30 minūtēm', async () => {
    expect((await submit(tokenA)).statusCode).toBe(200);
    await back(a, 40, 'graded_at');
    const late = await submit(tokenA);
    expect(late.statusCode).toBe(409);
    expect(late.body.code).toBe('SIM_FINISHED');
  });

  it('jauns sākums atiestata iesniegšanu un gaidīšanu', async () => {
    await begin(tokenA);
    expect((await row(a)).graded_at).toBeNull();
    expect((await submit(tokenA)).body.code).toBe('SIM_TOO_EARLY');
  });

  it('ar laiku 120 min jāgaida 10% (12 min), nevis tikai 2', async () => {
    await begin(tokenA, { minutes: 120 });
    await back(a, 5);
    expect((await submit(tokenA)).body.code).toBe('SIM_TOO_EARLY');
    await back(a, 13);
    expect((await submit(tokenA)).statusCode).toBe(200);
  });

  it('cita lietotāja sākums neder', async () => {
    expect((await submit(tokenB)).body.code).toBe('SIM_NOT_STARTED');
  });

  it('sākums bez fresh nepārraksta jau esošo sākumu', async () => {
    await begin(tokenB);
    await back(b, 30);
    const before = (await row(b)).started_at.getTime();
    expect((await begin(tokenB, { fresh: false })).statusCode).toBe(200);
    expect((await row(b)).started_at.getTime()).toBe(before);
  });

  it('sim-start pārbauda ievadi un pieslēgšanos', async () => {
    expect((await call(start, tokenA, { docId: 'x', minutes: 0 })).statusCode).toBe(400);
    expect((await call(start, tokenA, { docId, minutes: -5 })).statusCode).toBe(400);
    expect((await call(start, tokenA, { docId, minutes: 601 })).statusCode).toBe(400);
    expect((await call(start, tokenA, { docId: 2147483000, minutes: 0 })).statusCode).toBe(404);
    expect((await call(start, undefined, { docId, minutes: 0 })).statusCode).toBe(401);
    expect((await call(grade, undefined, { docId, answers: {} })).statusCode).toBe(401);
  });

  it('AI vērtēšana (tā saņem pareizās atbildes) ir pieejama tikai pēc iesniegšanas; nederīgs docId → 400', async () => {
    const aiGrade = (await import('../src/pages/api/exams/ai-grade.js')).default;
    const key = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'tests-nav-ipasa-atslega'; // DeepSeek netiek saukts: bez atbildēm nav ko vērtēt
    try {
      const c = await db.findById(a.id); // a jau ir iesniedzis (iepriekšējos testos)
      expect(c).toBeTruthy();
      expect((await call(aiGrade, tokenA, { docId, answers: {} })).statusCode).toBe(200);
      const c2 = await mkUser(db, 'sim-c');
      const tokenC = await db.createSession(c2.id);
      const r = await call(aiGrade, tokenC, { docId, answers: {} });
      expect(r.statusCode).toBe(409);
      expect(r.body.code).toBe('SIM_NOT_SUBMITTED');
      expect((await call(aiGrade, tokenA, { docId: 2147483648, answers: {} })).statusCode).toBe(400);
      expect((await call(grade, tokenA, { docId: 2147483648, answers: {} })).statusCode).toBe(400);
    } finally {
      if (key === undefined) delete process.env.DEEPSEEK_API_KEY; else process.env.DEEPSEEK_API_KEY = key;
    }
  });

  it('"Notīrīt datus" izdzēš simulāciju sākumus, un eksports tos satur', async () => {
    const full = await db.findById(b.id);
    const exp = await db.exportUser(full);
    expect(exp.examSimulations).toHaveLength(1);
    expect(exp.examSimulations[0]).toMatchObject({ docId, minutes: 0 });
    await db.clearUserData(b.id);
    expect(await row(b)).toBeUndefined();
    expect(await row(a)).toBeTruthy(); // cita lietotāja dati netiek skarti
  });
});
