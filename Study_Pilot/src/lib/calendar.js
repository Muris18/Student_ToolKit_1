// Mēneša kalendāra dati sākumlapai. Tīras funkcijas (bez pārlūka), datumi kā 'YYYY-MM-DD'.
import { examName } from './examDates';
import { isExamType } from './helpers';

const pad = (n) => String(n).padStart(2, '0');

export const MONTH_NAMES = ['Janvāris', 'Februāris', 'Marts', 'Aprīlis', 'Maijs', 'Jūnijs', 'Jūlijs', 'Augusts', 'Septembris', 'Oktobris', 'Novembris', 'Decembris'];

export const monthKey = (year, month) => `${year}-${pad(month + 1)}`;

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return monthKey(d.getUTCFullYear(), d.getUTCMonth());
}

// Mēneša dienas un tukšo šūnu skaits pirms 1. datuma (nedēļa sākas pirmdienā)
export function monthGrid(key) {
  const [y, m] = key.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  return { offset, days: Array.from({ length: count }, (_, i) => `${key}-${pad(i + 1)}`) };
}

// Plānotāja termiņi un valsts eksāmeni vienā sarakstā: { 'YYYY-MM-DD': [{ id, title, kind: 'state'|'exam'|'task', done, href }] }
export function eventsByDay(tasks = [], examDates = []) {
  const map = {};
  const add = (date, event) => { if (date) (map[date] = map[date] || []).push(event); };
  // Valsts eksāmena ieraksts ved uz tā plānu (kalendārs pats ir sākumlapā)
  for (const e of examDates || []) add(e.date, { id: `state-${e.grade}-${e.subject}`, title: `Valsts eksāmens: ${examName(e)}`, kind: 'state', done: false, href: `/plan?grade=${e.grade}&subject=${encodeURIComponent(e.subject)}` });
  for (const t of tasks) {
    add(t.dueDate, {
      id: t.id, title: t.title, kind: isExamType(t.type) ? 'exam' : 'task', done: t.status === 'completed',
      href: t.type === 'Pārbaudes darbs' ? `/parbaudes?id=${encodeURIComponent(t.id)}` : '/planner',
    });
  }
  return map;
}
