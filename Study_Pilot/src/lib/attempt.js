// Atbildes paraugu drīkst redzēt tikai pēc paša mēģinājuma. To pārbauda serveris (api/exams/answer.js),
// un saskarne (OfficialExams.js) to pašu noteikumu izmanto, lai ieslēgtu pogu.
export const MIN_ATTEMPT_CHARS = 20;
const MIN_DIFFERENT = 5; // "aaaaaaaaaaaaaaaaaaaa" nav mēģinājums


// 1 punkta uzdevumā pareizā atbilde bieži ir viens vārds vai skaitlis, tāpēc tur pietiek ar īsu atbildi.
// Vairāku punktu uzdevumā jāuzraksta risinājums. Punktus skolēns redz, tāpēc noteikums neko neatklāj.
export const needsSolution = (points) => Number(points) > 1;

export function isRealAttempt(text, points) {
  if (typeof text !== 'string') return false;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!needsSolution(points)) return /[\p{L}\p{N}]/u.test(clean);
  return clean.length >= MIN_ATTEMPT_CHARS && new Set(clean.toLowerCase().replace(/ /g, '')).size >= MIN_DIFFERENT;
}
