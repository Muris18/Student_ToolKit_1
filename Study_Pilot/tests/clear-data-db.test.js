import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';
import { rigaToday, addDays } from '../src/lib/examDates';

// "Notīrīt datus": POST /api/me/clear-data
describe.skipIf(!hasDb)('Datu notīrīšana (PostgreSQL)', () => {
  let db, clearApi, dataApi, user, other, token, taskId;
  const call = async (api, opts) => {
    const res = mockRes();
    await api(mockReq(opts), res);
    return res;
  };
  const attempt = () => ({ taskId, correct: false, at: new Date().toISOString() });
  const putData = (version, data) => call(dataApi, { method: 'PUT', cookie: token, body: { version, data } });
  const addDate = (userId) =>
    db.query("INSERT INTO user_exam_dates (user_id, subject, grade, exam_date) VALUES ($1, 'testa priekšmets', 12, $2)", [userId, addDays(rigaToday(), 30)]);
  const countDates = async (userId) =>
    (await db.query('SELECT count(*)::int AS n FROM user_exam_dates WHERE user_id = $1', [userId])).rows[0].n;

  beforeAll(async () => {
    db = await import('../src/server/db');
    clearApi = (await import('../src/pages/api/me/clear-data.js')).default;
    dataApi = (await import('../src/pages/api/me/data.js')).default;
    const doc = await db.query(
      "INSERT INTO exam_documents (subject, grade, year, session, title) VALUES ('testa priekšmets', 12, 2020, 'it-clear', 'IT notīrīšana') RETURNING id"
    );
    const task = await db.query("INSERT INTO exam_tasks (doc_id, number, text) VALUES ($1, '1.', 'Uzdevums') RETURNING id", [doc.rows[0].id]);
    taskId = task.rows[0].id;
    user = await mkUser(db, 'notirit');
    other = await mkUser(db, 'notirit-cits');
    token = await db.createSession(user.id);
  });
  afterAll(async () => {
    await db.query("DELETE FROM exam_documents WHERE session = 'it-clear'");
    await cleanup(db);
    await db.getPool().end();
  });

  it('bez pieslēgšanās → 401, cits avots → 403, vecā cilne → 409, GET → 405', async () => {
    expect((await call(clearApi, {})).statusCode).toBe(401);
    expect((await call(clearApi, { cookie: token, headers: { origin: 'https://cits.example' } })).statusCode).toBe(403);
    expect((await call(clearApi, { cookie: token, headers: { 'x-sp-user': other.id } })).statusCode).toBe(409);
    expect((await call(clearApi, { method: 'GET', cookie: token })).statusCode).toBe(405);
  });

  it('izdzēš mācību datus, eksāmenu mēģinājumus un datumus; citu lietotāju neaiztiek', async () => {
    const v0 = (await db.findById(user.id)).dataVersion;
    const saved = await putData(v0, { subjects: [{ id: 's1', name: 'Matemātika' }], examAttempts: [attempt()] });
    expect(saved.statusCode).toBe(200);
    // vecā rezerves kopija users.data->examAttempts, kāda ir vecākiem kontiem
    await db.query("UPDATE users SET data = jsonb_set(data, '{examAttempts}', $2::jsonb) WHERE id = $1", [user.id, JSON.stringify([attempt()])]);
    await addDate(user.id);
    await addDate(other.id);
    await db.syncAttempts(other.id, [attempt()]);

    const r = await call(clearApi, { cookie: token });
    expect(r.statusCode).toBe(200);
    expect(r.body.dataVersion).toBe(saved.body.version + 2);

    expect((await db.findById(user.id)).data).toEqual(db.emptyData());
    expect(await db.getAttempts(user.id)).toEqual([]);
    expect(await countDates(user.id)).toBe(0);
    expect(await countDates(other.id)).toBe(1);
    expect(await db.getAttempts(other.id)).toHaveLength(1);
  });

  it('ierīce ar veco versiju nevar atjaunot notīrītos mēģinājumus', async () => {
    const before = (await db.findById(user.id)).dataVersion;
    const old = attempt();
    expect((await putData(before, { examAttempts: [old] })).statusCode).toBe(200);
    expect((await call(clearApi, { cookie: token })).statusCode).toBe(200);

    const stale = await putData(before, { examAttempts: [old] });
    expect(stale.statusCode).toBe(409);
    expect(await db.getAttempts(user.id)).toEqual([]);
  });

  // Lapas aizvēršanas saglabāšana apsteidz klienta zināmo versiju par 1 (AppContext flush ar force)
  it('arī piespiedu saglabāšana ar veco versiju + 1 neatjauno notīrīto', async () => {
    const before = (await db.findById(user.id)).dataVersion;
    expect((await call(clearApi, { cookie: token })).statusCode).toBe(200);

    const forced = await putData(before + 1, { subjects: [{ id: 's1', name: 'Vecais' }], examAttempts: [attempt()] });
    expect(forced.statusCode).toBe(409);
    expect((await db.findById(user.id)).data.subjects).toEqual([]);
    expect(await db.getAttempts(user.id)).toEqual([]);
  });

  it('pēc notīrīšanas jauni mēģinājumi saglabājas', async () => {
    const v = (await db.findById(user.id)).dataVersion;
    expect((await putData(v, { examAttempts: [attempt()] })).statusCode).toBe(200);
    expect(await db.getAttempts(user.id)).toHaveLength(1);
  });
});
