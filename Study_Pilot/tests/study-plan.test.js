import { describe, it, expect } from 'vitest';
import { buildPlan, prioritize, addDays, topicLevel } from '../src/lib/studyPlan';

const t = (name, attempted, correct, total = 10) => ({ name, total, attempted, correct, pct: attempted ? Math.round((correct / attempted) * 100) : null });
const TOPICS = [t('labā', 10, 9), t('nemēģinātā lielā', 0, 0, 30), t('vidējā', 10, 6), t('vājā', 10, 2), t('maz datu', 2, 0), t('nemēģinātā', 0, 0, 5)];

describe('personīgais plāns līdz eksāmenam', () => {
  it('kārto: vājās, vidējās, maz datu, nemēģinātās (lielākā pirmā), labās', () => {
    expect(prioritize(TOPICS).map((x) => x.name)).toEqual(['vājā', 'vidējā', 'maz datu', 'nemēģinātā lielā', 'nemēģinātā', 'labā']);
    expect(topicLevel(t('x', 2, 2))).toBe('few');
    expect(topicLevel(t('x', 3, 0))).toBe('weak');
  });

  it('visas nemācītās tēmas sadala pa nedēļām, pēdējā ir atkārtošana', () => {
    const p = buildPlan({ topics: TOPICS, today: '2026-12-01', examDate: addDays('2026-12-01', 21) });
    expect(p.weeks.map((w) => w.kind)).toEqual(['study', 'study', 'review']);
    expect(p.weeks.flatMap((w) => w.topics.map((x) => x.name))).toEqual(['vājā', 'vidējā', 'maz datu', 'nemēģinātā lielā', 'nemēģinātā']);
    expect(p.weeks[0]).toMatchObject({ from: '2026-12-01', to: '2026-12-07' });
    expect(p.weeks[2].to).toBe('2026-12-21'); // diena pirms eksāmena
    expect(p.crowded).toBe(false);
  });

  it('ja laika vairāk nekā tēmu, vājākās atkārtojas', () => {
    const p = buildPlan({ topics: [t('vājā', 10, 2), t('vidējā', 10, 6)], today: '2026-12-01', examDate: addDays('2026-12-01', 35) });
    expect(p.weeks).toHaveLength(5);
    expect(p.weeks.slice(0, 4).map((w) => [w.topics[0].name, w.topics[0].repeat])).toEqual([['vājā', false], ['vidējā', false], ['vājā', true], ['vidējā', true]]);
  });

  it('īsā termiņā viss ir vienā nedēļā un brīdina par maz laika', () => {
    const p = buildPlan({ topics: TOPICS, today: '2026-12-01', examDate: '2026-12-04' });
    expect(p.weeks).toHaveLength(1);
    expect(p.weeks[0]).toMatchObject({ kind: 'study', from: '2026-12-01', to: '2026-12-03' });
    expect(p.weeks[0].topics).toHaveLength(5);
    expect(p.crowded).toBe(true);
  });

  it('ja visas tēmas ir labas, atliek tikai atkārtošana', () => {
    const p = buildPlan({ topics: [t('labā', 10, 9)], today: '2026-12-01', examDate: '2026-12-15' });
    expect(p.weeks.every((w) => w.kind === 'review')).toBe(true);
  });

  it('šodienas vai pagājušam eksāmenam plāna nav', () => {
    expect(buildPlan({ topics: TOPICS, today: '2026-12-01', examDate: '2026-12-01' }).weeks).toEqual([]);
    expect(buildPlan({ topics: TOPICS, today: '2026-12-01', examDate: '2026-11-01' }).weeks).toEqual([]);
  });
});
