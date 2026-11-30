import { describe, it, expect } from 'vitest';
import { parseAiJson } from '../src/lib/aiJson';

// DeepSeek JSON režīmā dažreiz raksta LaTeX ar vienu slīpsvītru. String.raw saglabā tekstu tieši tā, kā tas atnāk no modeļa.
describe('parseAiJson', () => {
  it('nepazaudē atbildi, ja LaTeX slīpsvītra nav dubultota (\\lg)', () => {
    const raw = String.raw`{"feedback":"$\lg 1000$ ir 3, jo $10^3=1000$"}`;
    expect(parseAiJson(raw).feedback).toBe(String.raw`$\lg 1000$ ir 3, jo $10^3=1000$`);
  });

  it('klusi nesabojā formulas, kas sākas kā JSON simboli (\\frac, \\times, \\neq, \\beta, \\rho)', () => {
    const raw = String.raw`{"t":"$\frac{1}{2} \times \beta \neq \rho \underline{x} \sqrt{2}$"}`;
    expect(parseAiJson(raw).t).toBe(String.raw`$\frac{1}{2} \times \beta \neq \rho \underline{x} \sqrt{2}$`);
  });

  it('pareizi dubultotas slīpsvītras paliek, kā ir', () => {
    const raw = JSON.stringify({ t: String.raw`$\lg 10 + \frac{1}{2}$` });
    expect(parseAiJson(raw).t).toBe(String.raw`$\lg 10 + \frac{1}{2}$`);
  });

  it('īsti JSON simboli paliek: jauna rinda, tabulācija, pēdiņas, unikods', () => {
    const raw = String.raw`{"t":"Pirmā.\nOtrā:\n- a\nb) variants\nun tā\t\"citāts\" ā"}`;
    expect(parseAiJson(raw).t).toBe('Pirmā.\nOtrā:\n- a\nb) variants\nun tā\t"citāts" ā');
  });

  it('nesabojā arī retākas komandas (\\boldsymbol, \\flat, \\tilde, \\textrm, \\nmid, \\rm)', () => {
    const tex = String.raw`$\boldsymbol{a} \bmod \flat \tilde{x} \tanh y \textrm{m} \nmid \rm kg \top$`;
    expect(parseAiJson(`{"t":"${tex}"}`).t).toBe(tex);
  });

  it('jauna rinda pirms latviešu vārda ar garumzīmi vai mīkstinājumu paliek jauna rinda', () => {
    expect(parseAiJson(String.raw`{"t":"Pirmā\neņem otru\nnoņem"}`).t).toBe('Pirmā\neņem otru\nnoņem');
  });

  it('noņem koda bloka apvalku', () => {
    expect(parseAiJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('nederīgam tekstam atgriež null', () => {
    expect(parseAiJson('nav json')).toBeNull();
    expect(parseAiJson('')).toBeNull();
    expect(parseAiJson(undefined)).toBeNull();
  });
});
