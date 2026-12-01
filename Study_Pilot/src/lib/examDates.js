// Valsts eksāmena datuma pārbaude (kopīga serverim un lapai; tīras funkcijas).
// Datumi ir virknes "GGGG-MM-DD", tāpēc tos var salīdzināt kā tekstu un laika joslas tos nenobīda.

export const MAX_YEARS_AHEAD = 2;

// Šodiena Latvijā neatkarīgi no tā, kādā laika joslā darbojas serveris
export const rigaToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Riga' }).format(now);

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 29. februārim pēc MAX_YEARS_AHEAD gadiem var nebūt atbilstoša datuma, tad ņem 28. februāri
export function lastAllowedDate(today) {
  const monthDay = today.slice(4) === '-02-29' ? '-02-28' : today.slice(4);
  return `${Number(today.slice(0, 4)) + MAX_YEARS_AHEAD}${monthDay}`;
}

// Pilnas dienas no `from` līdz `to` (negatīvs, ja `to` ir agrāk). Rēķina UTC, tāpēc pulksteņa maiņa neietekmē.
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

// "atlikusi 1 diena", "atlikušas 5 dienas" (1, 21, 31 … ir vienskaitlis, bet 11 nav)
export function daysLeftText(n) {
  if (n < 0) return 'Eksāmens ir pagājis';
  if (n === 0) return 'Šodien';
  const one = n % 10 === 1 && n % 100 !== 11;
  return `${one ? 'atlikusi' : 'atlikušas'} ${n} ${one ? 'diena' : 'dienas'}`;
}

export const examName = ({ subject, grade }) => `${subject.charAt(0).toUpperCase()}${subject.slice(1)}, ${grade}. klase`;

// Atgriež kļūdas tekstu vai null, ja datums der
export function examDateProblem(date, today = rigaToday()) {
  const real = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && addDays(date, 0) === date;
  if (!real) return 'Izvēlies eksāmena datumu';
  if (date < today) return 'Eksāmena datums nevar būt pagātnē';
  if (date > lastAllowedDate(today)) return `Datums ir pārāk tālu nākotnē (līdz ${MAX_YEARS_AHEAD} gadiem)`;
  return null;
}
