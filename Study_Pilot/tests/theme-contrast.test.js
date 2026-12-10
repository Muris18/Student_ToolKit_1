// Krāsu tēmu kontrasts: teksta pāri abās tēmās atbilst WCAG AA (≥ 4.5:1). Lasa tieši src/styles/globals.css.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const css = fs.readFileSync(path.join(__dirname, '../src/styles/globals.css'), 'utf8');

// Atrod bloku pēc atlasītāja sākuma un nolasa mainīgos "--nosaukums:R G B"
const tokens = (selector) => {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(\d+) (\d+) (\d+)\s*;/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]]]));
};
const lum = ([r, g, b]) => {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const themes = { paper: tokens(":root, [data-theme='paper']"), night: tokens("[data-theme='night']") };

// [teksta mainīgais, fona mainīgais, apraksts]
const pairs = [
  ['s900', 'bg', 'pamatteksts uz fona'], ['s900', 'w', 'pamatteksts uz kartītes'],
  ['s500', 'bg', 'sekundārais teksts uz fona'], ['s500', 'w', 'sekundārais teksts uz kartītes'],
  ['s400', 'bg', 'etiķetes uz fona'], ['s400', 'w', 'etiķetes uz kartītes'],
  ['w', 'acc', 'teksts uz akcenta pogas (Tailwind text-white = kartītes krāsa)'],
  ['acc', 'bg', 'akcenta teksts uz fona'], ['acc', 'w', 'akcenta teksts uz kartītes'],
  ['acc2', 'a50', 'akcenta teksts uz maigā akcenta fona'], ['acc2', 'a100', 'akcenta teksts uz akcenta joslas fona'],
  ['math', 'w', 'matemātikas krāsa uz kartītes'], ['lv', 'w', 'latviešu valodas krāsa uz kartītes'], ['en', 'w', 'angļu valodas krāsa uz kartītes'],
  ['math', 'bg', 'matemātikas krāsa uz fona'], ['lv', 'bg', 'latviešu valodas krāsa uz fona'], ['en', 'bg', 'angļu valodas krāsa uz fona'],
  ['m800', 'm50', 'brīdinājuma teksts (e-pasta paziņojums)'], ['r700', 'r50', 'kļūdas teksts (saglabāšanas paziņojums)'], ['e700', 'e50', 'veiksmes teksts'],
  ['s400', 's100', 'etiķetes uz pelēkā fona'], ['acc', 'a100', 'akcenta teksts uz akcenta joslas'], ['m800', 'm100', 'brīdinājuma teksts uz joslas'],
  ['w', 'e700', 'teksts uz zaļās pogas (emerald-600)'], ['w', 'r700', 'teksts uz sarkanās pogas (rose-600)'],
  ['math', 't-math', 'matemātikas krāsa uz sava lauciņa'], ['lv', 't-lv', 'latviešu valodas krāsa uz sava lauciņa'], ['en', 't-en', 'angļu valodas krāsa uz sava lauciņa'],
  ['s900', 't-math', 'teksts uz matemātikas lauciņa'], ['s900', 't-lv', 'teksts uz latviešu valodas lauciņa'], ['s900', 't-en', 'teksts uz angļu valodas lauciņa'],
];

describe.each(Object.keys(themes))('tēma %s', (name) => {
  const t = themes[name];
  it('visi vajadzīgie mainīgie ir definēti', () => {
    for (const [fg, bg] of pairs) { expect(t[fg], `--${fg}`).toBeDefined(); expect(t[bg], `--${bg}`).toBeDefined(); }
  });
  it.each(pairs)('%s uz %s ≥ 4.5 (%s)', (fg, bg) => {
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
