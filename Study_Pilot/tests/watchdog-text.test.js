import { describe, expect, it } from 'vitest';
import { sanitize, cleanStack, fingerprint, isCodeBug, fallbackExplanation } from '../src/lib/watchdogText';

describe('watchdog: teksta tīrīšana', () => {
  it('noņem e-pastus, žetonus, ID un savienojumu virknes', () => {
    const t = sanitize('Neizdevās: anna@skola.lv Bearer abcdef1234567890 sp_session=deadbeef postgres://sp:parole@db:5432/sp 3f2b8c1e-1111-4222-8333-444455556666');
    expect(t).not.toMatch(/anna@skola\.lv|abcdef1234567890|deadbeef|parole@|3f2b8c1e/);
    expect(t).toContain('<e-pasts>');
    expect(t).toContain('postgres://<savienojums>');
  });

  it('noņem Stripe atslēgas, personas kodus un IP adreses', () => {
    const t = sanitize('sk_live_abcdefghijklmnop 010101-12345 klients 192.168.1.20');
    expect(t).not.toMatch(/sk_live|010101-12345|192\.168/);
  });

  it('noņem pēdiņās ierakstītus noslēpumus un JSON/DB lietotāja vērtības', () => {
    const t = sanitize('password: "Slepens123" {"token":"abc999xyz"} invalid input syntax for type integer: "Anna Ozola 5. klase"');
    expect(t).not.toMatch(/Slepens123|abc999xyz|Anna Ozola/);
  });

  it('noņem JWT, Stripe ID, Telegram žetonu un personas kodu bez domuzīmes', () => {
    const t = sanitize('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abcdefghij cus_Nabc123456 sub_1Abcdef123 123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw 01010112345');
    expect(t).not.toMatch(/eyJhbGci|cus_N|sub_1A|AAHdqTcv|01010112345/);
  });

  it('noņem IPv6 adreses', () => {
    expect(sanitize('klients 2001:db8:85a3:0:0:8a2e:370:7334 savienojās')).not.toContain('2001:db8');
  });

  it('saīsina garu tekstu', () => {
    expect(sanitize('a'.repeat(5000), 100).length).toBeLessThanOrEqual(101);
  });

  it('garš lietotāja teksts nebloķē notikumu cilpu', () => {
    for (const big of ['a'.repeat(200000), 'a.'.repeat(100000), 'x@'.repeat(100000), `Unexpected token ${'"'.repeat(100000)}`]) {
      const t0 = Date.now();
      sanitize(big, 600);
      cleanStack(`Error: ${big}\n    at f (src/a.js:1:1)`);
      expect(Date.now() - t0).toBeLessThan(500);
    }
  });

  it('noņem JSON.parse kļūdas fragmentu ar lietotāja tekstu', () => {
    const out = sanitize(`Unexpected token 'h', "hello secr"... is not valid JSON`);
    expect(out).not.toContain('hello');
    expect(out).toContain('is not valid JSON');
  });

  it('e-pastu joprojām atrod parastā tekstā', () => {
    expect(sanitize('Rakstīt uz anna.liepa+skola@epasts.example.lv lūdzu')).toBe('Rakstīt uz <e-pasts> lūdzu');
  });

  it('steks tiek saīsināts un notīrīts no lokālajiem ceļiem', () => {
    const stack = Array.from({ length: 20 }, (_, i) => String.raw`    at f${i} (C:\Users\vards\proj\src\server\db.js:${i}:1)`).join('\n');
    const out = cleanStack(stack);
    expect(out.split('\n').length).toBe(8);
    expect(out).not.toContain('vards');
    expect(out).toContain('src/server/db.js');
  });
});

describe('watchdog: pirkstu nospiedums un klasifikācija', () => {
  const stack = 'Error: x\n    at handler (/app/src/pages/api/a.js:10:5)';
  it('vienāda kļūda ar citiem skaitļiem dod vienu pirkstu nospiedumu', () => {
    expect(fingerprint('api:a', 'Nav lietotāja 12', stack)).toBe(fingerprint('api:a', 'Nav lietotāja 987', stack));
  });
  it('cits avots dod citu pirkstu nospiedumu', () => {
    expect(fingerprint('api:a', 'x', stack)).not.toBe(fingerprint('api:b', 'x', stack));
  });
  it('koda kļūdas ir labojamas, infrastruktūra un ārējie pakalpojumi nav', () => {
    expect(isCodeBug('api:quiz/generate', "Cannot read properties of undefined (reading 'map')")).toBe(true);
    expect(isCodeBug('api:quiz/generate', 'connect ECONNREFUSED 127.0.0.1:5432')).toBe(false);
    expect(isCodeBug('ai:deepseek', 'DeepSeek atbildēja ar kodu 500')).toBe(false);
    expect(isCodeBug('health:db', 'Datubāze nav pieejama')).toBe(false);
    expect(isCodeBug('server:db-pool', 'Connection terminated unexpectedly')).toBe(false);
    expect(isCodeBug('server:uncaughtException', 'Cannot read properties of undefined')).toBe(false);
    expect(isCodeBug('api:rooms/[code]', 'Connection terminated unexpectedly')).toBe(false);
  });
  it('rezerves skaidrojums ir latviski un nav tukšs katram avotam', () => {
    for (const s of ['health:db', 'health:ai-konts', 'health:disks', 'ai:deepseek', 'billing:stripe', 'email:send', 'api:x']) {
      expect(fallbackExplanation(s).length).toBeGreaterThan(20);
    }
  });
});
