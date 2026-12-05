import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';
import { isRealAttempt } from '../src/lib/attempt';

const ATTEMPT = 'Vispirms izsaku x no vienādojuma un ievietoju';

describe('kas skaitās paša mēģinājums', () => {
  it('vairāku punktu uzdevumā prasa risinājumu: vismaz 20 zīmes un ne vienu atkārtotu zīmi', () => {
    expect(isRealAttempt(ATTEMPT, 3)).toBe(true);
    for (const bad of ['', 'x = 3', '                         ', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'ab ab ab ab ab ab ab ab ab', undefined, 12345]) {
      expect(isRealAttempt(bad, 3), String(bad)).toBe(false);
    }
  });

  it('1 punkta uzdevumā pietiek ar īsu atbildi, bet ne ar tukšu vai tikai zīmēm', () => {
    for (const ok of ['5', 'vacation', 'x = 3']) expect(isRealAttempt(ok, 1), ok).toBe(true);
    for (const bad of ['', '   ', '...', '?!', undefined]) expect(isRealAttempt(bad, 1), String(bad)).toBe(false);
  });
});

describe.skipIf(!hasDb)('Treniņa atbilžu ierobežojumi (PostgreSQL)', () => {
  const SUBJECT = 'it-trenins';
  let db, answer, check, a, b, tokenA, tokenB, ids;
  const call = async (handler, cookie, body) => {
    const res = mockRes();
    await handler(mockReq({ method: 'POST', body, cookie }), res);
    return res;
  };

  beforeAll(async () => {
    db = await import('../src/server/db');
    answer = (await import('../src/pages/api/exams/answer.js')).default;
    check = (await import('../src/pages/api/exams/check.js')).default;
    const docId = await (await import('../src/server/exams')).saveDoc(db.getPool(), {
      subject: SUBJECT, grade: 12, year: 2094, session: 'tests', title: 'Treniņa tests',
      tasks: [
        { number: '1.1', options: ['a', 'b', 'c', 'd'], answer: 'C', text: 'Pirmais' },
        { number: '1.2', options: ['a', 'b'], answer: 'A', text: 'Otrais' },
        { number: 'II.1', kind: 'open', answer: 'Paraugatbilde', points: 3, text: 'Atvērtais' },
        { number: 'II.2', kind: 'open', answer: 'vārds', points: 1, text: 'Viens vārds' },
      ],
    });
    const rows = (await db.query('SELECT number, id FROM exam_tasks WHERE doc_id = $1', [docId])).rows;
    ids = Object.fromEntries(rows.map((r) => [r.number, r.id]));
    a = await mkUser(db, 'trenins-a');
    b = await mkUser(db, 'trenins-b');
    tokenA = await db.createSession(a.id);
    tokenB = await db.createSession(b.id);
  });
  afterAll(async () => {
    await db.query('DELETE FROM exam_documents WHERE subject = $1', [SUBJECT]);
    await cleanup(db);
    await db.getPool().end();
  });

  it('atbildes paraugu bez paša mēģinājuma nedod', async () => {
    for (const attempt of [undefined, '', 'nezinu', 'aaaaaaaaaaaaaaaaaaaaaaaaa']) {
      const r = await call(answer, tokenA, { taskId: ids['II.1'], attempt });
      expect(r.statusCode).toBe(400);
      expect(r.body.code).toBe('ATTEMPT_REQUIRED');
      expect(JSON.stringify(r.body)).not.toContain('Paraugatbilde');
    }
    const ok = await call(answer, tokenA, { taskId: ids['II.1'], attempt: ATTEMPT });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.answer).toBe('Paraugatbilde');
  });

  it('1 punkta uzdevumam pietiek ar īsu atbildi', async () => {
    const r = await call(answer, tokenA, { taskId: ids['II.2'], attempt: 'mans' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toEqual({ answer: 'vārds', solution: expect.any(String) });
  });

  it('ne vairāk par 40 paraugu atvēršanām stundā', async () => {
    for (let i = 0; i < 40; i += 1) expect((await call(answer, tokenB, { taskId: ids['II.1'], attempt: ATTEMPT })).statusCode).toBe(200);
    const r = await call(answer, tokenB, { taskId: ids['II.1'], attempt: ATTEMPT });
    expect(r.statusCode).toBe(429);
    expect(r.body).not.toHaveProperty('answer');
  });

  it('vienam testa uzdevumam 2 mēģinājumi; trešais noraidīts, citi uzdevumi un citi lietotāji nav skarti', async () => {
    const guess = (token, task, key) => call(check, token, { taskId: ids[task], answer: key });
    expect((await guess(tokenA, '1.1', 'A')).body.correct).toBe(false);
    expect((await guess(tokenA, '1.1', 'B')).body.correct).toBe(false);
    const third = await guess(tokenA, '1.1', 'C');
    expect(third.statusCode).toBe(429);
    expect(third.body).not.toHaveProperty('correct');
    expect((await guess(tokenA, '1.2', 'A')).body.correct).toBe(true);
    expect((await guess(tokenB, '1.1', 'C')).body.correct).toBe(true);
  });
});
