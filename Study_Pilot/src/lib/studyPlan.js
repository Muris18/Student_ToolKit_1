// Personīgais plāns līdz eksāmenam no tēmu kartes. Bez AI: tīrs aprēķins, neko neglabā,
// tāpēc plāns vienmēr atbilst jaunākajiem rezultātiem un šīs dienas datumam.
import { daysBetween } from './examDates';

export const MIN_ATTEMPTS = 3; // mazāk mēģinājumu — vēl par maz, lai spriestu

export const topicLevel = (t) => (t.pct === null ? 'none' : t.attempted < MIN_ATTEMPTS ? 'few' : t.pct < 50 ? 'weak' : t.pct < 80 ? 'mid' : 'good');

const ORDER = { weak: 0, mid: 1, few: 2, none: 3, good: 4 };

// Vājās vispirms; vienā līmenī — zemāks procents, tad tēma ar vairāk uzdevumiem eksāmenos
export const prioritize = (topics) => topics
  .map((t) => ({ ...t, level: topicLevel(t) }))
  .sort((a, b) => ORDER[a.level] - ORDER[b.level] || (a.pct ?? 101) - (b.pct ?? 101) || b.total - a.total || a.name.localeCompare(b.name, 'lv'));

export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const CROWDED = 3; // vairāk tēmu nedēļā — brīdinām, ka laika ir maz

// Atgriež { days, weeks: [{ from, to, kind: 'study'|'review', topics }], crowded }.
// Nedēļas skaita no šodienas. Ja ir vismaz divas, pēdējā ir atkārtošanai un simulācijai.
export function buildPlan({ topics, today, examDate }) {
  const days = daysBetween(today, examDate);
  if (!(days > 0)) return { days, weeks: [], crowded: false };
  const count = Math.ceil(days / 7);
  const sorted = prioritize(topics);
  const toLearn = sorted.filter((t) => t.level !== 'good');
  const studyCount = count > 1 ? count - 1 : 1;

  const slots = Array.from({ length: studyCount }, () => []);
  if (toLearn.length >= studyCount) {
    // Visas tēmas sadala vienmērīgi, pēc prioritātes
    const base = Math.floor(toLearn.length / studyCount);
    const extra = toLearn.length % studyCount;
    let next = 0;
    slots.forEach((slot, i) => {
      const size = base + (i < extra ? 1 : 0);
      slot.push(...toLearn.slice(next, next + size));
      next += size;
    });
  } else if (toLearn.length) {
    // Laika vairāk nekā tēmu: pēc pirmās kārtas sāk no vājākajām vēlreiz
    slots.forEach((slot, i) => slot.push({ ...toLearn[i % toLearn.length], repeat: i >= toLearn.length }));
  }

  const week = (i, kind, list) => ({
    from: addDays(today, i * 7),
    to: addDays(today, Math.min(i * 7 + 6, days - 1)),
    kind,
    topics: list,
  });
  // Ja nav ko mācīties (visas tēmas labas), visas nedēļas ir atkārtošana
  const weeks = slots.map((list, i) => week(i, list.length ? 'study' : 'review', list));
  if (count > 1) weeks.push(week(count - 1, 'review', []));
  return { days, weeks, crowded: slots.some((s) => s.length > CROWDED) };
}
