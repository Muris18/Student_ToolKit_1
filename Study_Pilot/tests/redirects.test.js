import { describe, it, expect } from 'vitest';
import { safeNext, afterRegisterPath } from '../src/lib/redirects';

describe('pāradresācija pēc pieslēgšanās', () => {
  it('atļauj šīs vietnes ceļus', () => {
    expect(safeNext('/exams?mode=ai', '/dashboard')).toBe('/exams?mode=ai');
    expect(safeNext('/rooms/ABC123', '/dashboard')).toBe('/rooms/ABC123');
  });

  it('noraida ārējas adreses un ne-tekstu', () => {
    for (const bad of ['https://slikta.lv', '//slikta.lv', '/\\slikta.lv', '/\t/slikta.lv', '/\n/slikta.lv', 'javascript:alert(1)', '', undefined, ['/a', '/b']]) {
      expect(safeNext(bad, '/dashboard')).toBe('/dashboard');
    }
  });
});

describe('pēc reģistrācijas', () => {
  it('jauns lietotājs nonāk ceļvedī, arī ja viņu atsūtīja paneļa pieslēgšanās lapa', () => {
    expect(afterRegisterPath(undefined, true)).toBe('/start');
    expect(afterRegisterPath('/dashboard', true)).toBe('/start');
    expect(afterRegisterPath('//slikta.lv', true)).toBe('/start');
  });

  it('konkrēts mērķis ir svarīgāks par ceļvedi', () => {
    expect(afterRegisterPath('/premium', true)).toBe('/premium');
    expect(afterRegisterPath('/rooms/ABC123', true)).toBe('/rooms/ABC123');
  });

  it('jau pieslēgts lietotājs, kas atver reģistrāciju, ceļvedī netiek sūtīts', () => {
    expect(afterRegisterPath(undefined, false)).toBe('/dashboard');
    expect(afterRegisterPath('/dashboard', false)).toBe('/dashboard');
  });
});
