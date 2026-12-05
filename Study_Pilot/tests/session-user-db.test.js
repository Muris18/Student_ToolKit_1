import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';

// Viens pārlūks, vairākas cilnes: vecā cilne rāda lietotāju A, bet sīkdatne jau pieder lietotājam B.
// Klients galvenē x-sp-user sūta, par ko tas sevi uzskata; ja tas nesakrīt ar sesiju, nedrīkst notikt nekas.
describe.skipIf(!hasDb)('Cilnes lietotājs un sesijas lietotājs (PostgreSQL)', () => {
  let db, saveData, me, a, b, tokenB;
  const run = async (handler, opts) => {
    const res = mockRes();
    await handler(mockReq(opts), res);
    return res;
  };

  beforeAll(async () => {
    db = await import('../src/server/db');
    saveData = (await import('../src/pages/api/me/data.js')).default;
    me = (await import('../src/pages/api/me/index.js')).default;
    a = await mkUser(db, 'cilne-a');
    b = await mkUser(db, 'cilne-b');
    tokenB = await db.createSession(b.id);
  });
  afterAll(async () => { await cleanup(db); await db.getPool().end(); });

  it('A dati ar B sīkdatni tiek noraidīti: 409 un B kontā nekas nemainās', async () => {
    const data = { ...db.emptyData(), activity: ['2026-01-01'], examAttempts: [{ taskId: 1, correct: false, at: new Date().toISOString() }] };
    const r = await run(saveData, { method: 'PUT', body: { data, version: 0 }, cookie: tokenB, headers: { 'x-sp-user': a.id } });
    expect(r.statusCode).toBe(409);
    expect(r.body.code).toBe('USER_MISMATCH');
    const after = await db.findById(b.id);
    expect(after.data.activity || []).toEqual([]);
    expect(after.dataVersion).toBe(b.dataVersion);
    const attempts = await db.query('SELECT count(*)::int AS n FROM exam_attempts WHERE user_id = $1', [b.id]);
    expect(attempts.rows[0].n).toBe(0);
  });

  it('veca cilne nevar izdzēst cita lietotāja kontu', async () => {
    const r = await run(me, { method: 'DELETE', cookie: tokenB, headers: { 'x-sp-user': a.id } });
    expect(r.statusCode).toBe(409);
    expect(await db.findById(b.id)).toBeTruthy();
  });

  it('veca cilne ar "Iziet" neizraksta citu lietotāju', async () => {
    const logout = (await import('../src/pages/api/auth/logout.js')).default;
    const r = await run(logout, { cookie: tokenB, headers: { 'x-sp-user': a.id } });
    expect(r.statusCode).toBe(409);
    expect(r.body.code).toBe('USER_MISMATCH');
    expect(r.headers['set-cookie']).toBeUndefined();
    expect((await run(me, { method: 'GET', cookie: tokenB })).statusCode).toBe(200);
  });

  // Pirmās reizes ceļvedis sūta tikai klasi; pārējie profila lauki nedrīkst pazust
  it('daļēja profila saglabāšana (tikai klase) patur pārējos laukus', async () => {
    const r = await run(me, { method: 'PATCH', body: { profile: { level: 'klase', grade: 9 } }, cookie: tokenB });
    expect(r.statusCode).toBe(200);
    const after = await db.findById(b.id);
    expect(after.profile).toMatchObject({ firstName: 'Tests', lastName: 'cilne-b', level: 'klase', grade: 9 });
  });

  it('ar pareizu lietotāju un bez galvenes pieprasījums darbojas', async () => {
    expect((await run(me, { method: 'GET', cookie: tokenB, headers: { 'x-sp-user': b.id } })).statusCode).toBe(200);
    expect((await run(me, { method: 'GET', cookie: tokenB })).statusCode).toBe(200);
  });
});
