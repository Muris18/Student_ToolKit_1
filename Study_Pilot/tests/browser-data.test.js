import { describe, it, expect } from 'vitest';
import { simKey, clearUserBrowserData, clearStudyDrafts } from '../src/lib/browserData';

// Vienkāršs pārlūka krātuves aizvietotājs (testi darbojas bez pārlūka)
function fakeStorage(init) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()].sort(),
  };
}

describe('pārlūkā glabātie lietotāja dati', () => {
  it('katram kontam sava simulācijas atslēga, tāpēc cits konts neredz atbildes', () => {
    expect(simKey('a', 32)).not.toBe(simKey('b', 32));
  });

  it('izrakstoties izdzēš lietotāja datus, bet patur tēmu un izvēlnes iestatījumus', () => {
    const local = fakeStorage({
      'sp-sim-32': '{}', [simKey('a', 32)]: '{}', [simKey('b', 5)]: '{}', 'sp-focus': '{}', 'sp-room-saved': '[]',
      'sp-theme': 'paper', 'sp-nav-open': '{}', cits: '1',
    });
    const session = fakeStorage({ 'sp-ai-draft': 'teksts', cits: '1' });
    clearUserBrowserData(local, session);
    expect(local.keys()).toEqual(['cits', 'sp-nav-open', 'sp-theme']);
    expect(session.keys()).toEqual(['cits']);
  });

  // Citādi vēlāk pabeigta veca simulācija ierakstītu atbildes notīrītajā kontā
  it('"Notīrīt datus" izdzēš nepabeigtās simulācijas un AI melnrakstu, bet ne pārējo', () => {
    const local = fakeStorage({ [simKey('a', 32)]: '{}', 'sp-sim-32': '{}', 'sp-focus': '{}', 'sp-room-saved': '[]', 'sp-theme': 'paper' });
    const session = fakeStorage({ 'sp-ai-draft': 'teksts', cits: '1' });
    clearStudyDrafts(local, session);
    expect(local.keys()).toEqual(['sp-focus', 'sp-room-saved', 'sp-theme']);
    expect(session.keys()).toEqual(['cits']);
  });

  it('neizraisa kļūdu, ja krātuve nav pieejama', () => {
    const broken = { get length() { throw new Error('bloķēts'); }, removeItem: () => { throw new Error('bloķēts'); } };
    expect(() => clearUserBrowserData(broken, broken)).not.toThrow();
    expect(() => clearUserBrowserData()).not.toThrow();
  });
});
