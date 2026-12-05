// Kurp doties pēc pieslēgšanās vai reģistrācijas (?next=...).
// Atļauts tikai šīs vietnes ceļš: "//cita-vietne" un "/\cita-vietne" pārlūks saprot kā ārēju adresi,
// un tabulācijas vai rindu pārnesumus tas pirms tam izmet.
export function safeNext(value, fallback) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return /[\\\u0000-\u001f]/.test(value) ? fallback : value;
}

// Pēc reģistrācijas jauns lietotājs nonāk pirmās reizes ceļvedī. Konkrēts mērķis (piem., /premium) ir svarīgāks;
// "/dashboard" nav konkrēts mērķis, jo to pieliek pati pieslēgšanās lapa. created = konts izveidots tikko.
export function afterRegisterPath(query, created) {
  const target = safeNext(query, null);
  if (target && !(created && target === '/dashboard')) return target;
  return created ? '/start' : '/dashboard';
}
