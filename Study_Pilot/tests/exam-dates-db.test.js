import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { hasDb, mkUser, cleanup, mockReq, mockRes } from './helpers/db.js';
import { examDateProblem, rigaToday, addDays, daysLeftText, examName, daysBetween, lastAllowedDate } from '../src/lib/examDates';

describe('atpakaļskaitīšanas teksti', () => {
  it('locījums atbilst dienu skaitam', () => {
    expect(daysLeftText(0)).toBe('Šodien');
    expect(daysLeftText(1)).toBe('atlikusi 1 diena');
    expect(daysLeftText(2)).toBe('atlikušas 2 dienas');
    expect(daysLeftText(11)).toBe('atlikušas 11 dienas');
    expect(daysLeftText(21)).toBe('atlikusi 21 diena');
    expect(daysLeftText(-1)).toBe('Eksāmens ir pagājis');
  });

  it('eksāmena nosaukums ar lielo burtu un klasi', () => {
    expect(examName({ subject: 'latviešu valoda', grade: 9 })).toBe('Latviešu valoda, 9. klase');
  });
});

describe('eksāmena datuma pārbaude', () => {
  const today = '2026-12-01';

  it('pieņem šodienu un datumu līdz 2 gadiem uz priekšu', () => {
    expect(examDateProblem('2026-12-01', today)).toBeNull();
    expect(examDateProblem('2027-05-20', today)).toBeNull();
    expect(examDateProblem('2028-12-01', today)).toBeNull();
  });

  it('noraida pagātni, pārāk tālu nākotni, neesošu datumu un nederīgu formātu', () => {
    for (const bad of ['2026-11-30', '2028-12-02', '2027-02-30', '20.05.2027', '', null, 20270520]) {
      expect(examDateProblem(bad, today), String(bad)).toBeTruthy();
    }
  });

  it('29. februārī tālākais atļautais datums ir īsts datums', () => {
    expect(lastAllowedDate('2028-02-29')).toBe('2030-02-28');
    expect(lastAllowedDate('2026-12-01')).toBe('2028-12-01');
  });

  it('atlikušās dienas skaita no dotās šodienas, arī pāri pulksteņa maiņai', () => {
    expect(daysBetween('2026-12-01', '2026-12-01')).toBe(0);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2026-12-02', '2026-12-01')).toBe(-1);
  });

  it('šodienu rēķina pēc Rīgas laika (ziemā UTC+2)', () => {
    expect(rigaToday(new Date('2026-11-30T22:30:00Z'))).toBe('2026-12-01');
    expect(rigaToday(new Date('2026-11-30T21:30:00Z'))).toBe('2026-11-30');
  });
});

describe.skipIf(!hasDb)('Valsts eksāmenu datumi (PostgreSQL)', () => {
  let db, api, user, other, token, otherToken, option;
  const run = async (opts) => {
    const res = mockRes();
    await api(mockReq(opts), res);
    return res;
  };
  const soon = addDays(rigaToday(), 100);
  const later = addDays(rigaToday(), 150);

  beforeAll(async () => {
    db = await import('../src/server/db');
    api = (await import('../src/pages/api/me/exam-dates.js')).default;
    user = await mkUser(db, 'datumi');
    other = await mkUser(db, 'datumi-cits');
    token = await db.createSession(user.id);
    otherToken = await db.createSession(other.id);
    // Savs testa eksāmens, lai tests nav atkarīgs no ielādētajiem VIAA failiem
    await db.query(
      "INSERT INTO exam_documents (subject, grade, year, session, title) VALUES ('testa priekšmets', 12, 2020, 'it-datumi', 'IT datumi') ON CONFLICT DO NOTHING"
    );
    option = { subject: 'testa priekšmets', grade: 12 };
  });
  afterAll(async () => {
    await db.query("DELETE FROM exam_documents WHERE session = 'it-datumi'");
    await cleanup(db);
    await db.getPool().end();
  });

  it('sākumā datumu nav, un izvēlei ir priekšmeti no eksāmenu datubāzes', async () => {
    const r = await run({ method: 'GET', cookie: token });
    expect(r.statusCode).toBe(200);
    expect(r.body.dates).toEqual([]);
    expect(r.body.options).toContainEqual(option);
  });

  it('saglabā datumu, atkārtota saglabāšana to maina, nevis dublē', async () => {
    expect((await run({ method: 'PUT', body: { ...option, date: soon }, cookie: token })).body.dates).toEqual([{ ...option, date: soon }]);
    expect((await run({ method: 'PUT', body: { ...option, date: later }, cookie: token })).body.dates).toEqual([{ ...option, date: later }]);
  });

  it('noraida nezināmu priekšmetu, klasi un pagātnes datumu', async () => {
    expect((await run({ method: 'PUT', body: { subject: 'burvestības', grade: 12, date: soon }, cookie: token })).statusCode).toBe(400);
    expect((await run({ method: 'PUT', body: { ...option, grade: 7, date: soon }, cookie: token })).statusCode).toBe(400);
    expect((await run({ method: 'PUT', body: { ...option, date: '2020-01-01' }, cookie: token })).statusCode).toBe(400);
  });

  it('cits lietotājs datumu neredz un nevar izdzēst', async () => {
    expect((await run({ method: 'GET', cookie: otherToken })).body.dates).toEqual([]);
    await run({ method: 'DELETE', body: option, cookie: otherToken });
    expect((await run({ method: 'GET', cookie: token })).body.dates).toHaveLength(1);
  });

  it('bez pieslēgšanās → 401, cits izcelsmes avots → 403, vecā cilne → 409', async () => {
    expect((await run({ method: 'GET' })).statusCode).toBe(401);
    expect((await run({ method: 'PUT', body: { ...option, date: soon }, cookie: token, headers: { origin: 'https://ļaunais.example' } })).statusCode).toBe(403);
    expect((await run({ method: 'DELETE', body: option, cookie: token, headers: { 'x-sp-user': other.id } })).statusCode).toBe(409);
  });

  it('dzēšot nederīgu klasi vai priekšmetu → 400, nevis servera kļūda', async () => {
    for (const body of [{ ...option, grade: 100000 }, { ...option, grade: 0 }, { subject: 'a\u0000b', grade: 12 }, { subject: 'x'.repeat(81), grade: 12 }, { all: true }]) {
      expect((await run({ method: 'DELETE', body, cookie: token })).statusCode, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
  });

  it('datums ir datu eksportā', async () => {
    const out = await db.exportUser(await db.findById(user.id));
    expect(out.examDates).toEqual([{ ...option, date: later, updatedAt: expect.any(Date) }]);
  });

  it('dzēš datumu', async () => {
    expect((await run({ method: 'DELETE', body: option, cookie: token })).body.dates).toEqual([]);
  });

  it('dzēšot kontu, datumi tiek izdzēsti līdzi', async () => {
    await run({ method: 'PUT', body: { ...option, date: soon }, cookie: token });
    await db.deleteUser(user.id);
    const left = await db.query('SELECT count(*)::int AS n FROM user_exam_dates WHERE user_id = $1', [user.id]);
    expect(left.rows[0].n).toBe(0);
  });
});
