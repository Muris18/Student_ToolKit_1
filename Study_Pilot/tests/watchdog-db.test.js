import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { hasDb } from './helpers/db.js';

// Watchdog: kļūdas ieraksts datubāzē, atkārtojumu skaitīšana, personas datu notīrīšana, Telegram paziņojumi
describe.skipIf(!hasDb)('Watchdog (PostgreSQL)', () => {
  let db, wd;
  const sent = [];
  const SRC = 'api:it-watchdog';

  beforeAll(async () => {
    process.env.WATCHDOG_ENABLED = '1';
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    process.env.TELEGRAM_CHAT_ID = '1';
    delete process.env.DEEPSEEK_API_KEY; // skaidrojums būs rezerves teksts, bez tīkla
    vi.stubGlobal('fetch', async (url, opts) => { sent.push({ url, body: JSON.parse(opts.body) }); return { ok: true }; });
    db = await import('../src/server/db');
    wd = await import('../src/server/watchdog');
    await db.query("DELETE FROM watchdog_events WHERE source LIKE 'api:it-%'");
  });
  afterAll(async () => {
    await db.query("DELETE FROM watchdog_events WHERE source LIKE 'api:it-%'");
    vi.unstubAllGlobals();
    delete process.env.WATCHDOG_ENABLED;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  });

  it('jauna kļūda: ieraksts, paziņojums Telegram un nav personas datu', async () => {
    const id = await wd.reportError(SRC, new Error('Neizdevās anna@skola.lv sp_session=abc123 ar lietotāju 42'));
    expect(id).toBeGreaterThan(0);
    const row = (await db.query('SELECT * FROM watchdog_events WHERE id = $1', [id])).rows[0];
    expect(row.message).not.toMatch(/anna@skola\.lv|abc123/);
    expect(row.fixable).toBe(true);
    expect(row.explanation.length).toBeGreaterThan(10);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toContain('api.telegram.org/bottest-token/sendMessage');
    expect(sent[0].body.text).toContain('Kas tas nozīmē');
    expect(sent[0].body.text).not.toMatch(/anna@skola\.lv/);
  });

  it('atkārtota kļūda tiek saskaitīta un nesūta jaunu ziņu', async () => {
    const before = sent.length;
    await wd.reportError(SRC, new Error('Neizdevās anna@skola.lv sp_session=abc123 ar lietotāju 77'));
    const row = (await db.query('SELECT count FROM watchdog_events WHERE source = $1', [SRC])).rows[0];
    expect(row.count).toBe(2);
    expect(sent.length).toBe(before);
  });

  it('atrisināta kļūda, kas atkārtojas, atkal kļūst par jaunu', async () => {
    await db.query("UPDATE watchdog_events SET status = 'resolved' WHERE source = $1", [SRC]);
    await wd.reportError(SRC, new Error('Neizdevās anna@skola.lv sp_session=abc123 ar lietotāju 5'));
    const row = (await db.query('SELECT status FROM watchdog_events WHERE source = $1', [SRC])).rows[0];
    expect(row.status).toBe('new');
  });

  it('avots tiek notīrīts un apcirpts, pirms tas nonāk datubāzē', async () => {
    const id = await wd.reportError(`api:it-rooms/anna@skola.lv/${'x'.repeat(300)}`, new Error('avota tests'));
    const row = (await db.query('SELECT source FROM watchdog_events WHERE id = $1', [id])).rows[0];
    expect(row.source).not.toContain('anna@skola.lv');
    expect(row.source.length).toBeLessThanOrEqual(81);
  });

  it('reportError nekad neizmet kļūdu, pat ja ievade ir dīvaina', async () => {
    await expect(wd.reportError('api:it-weird', undefined)).resolves.not.toThrow();
    await expect(wd.reportError('api:it-weird2', { stack: 5 })).resolves.not.toThrow();
  });
});
