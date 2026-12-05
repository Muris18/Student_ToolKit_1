// Atbildes paraugu drīkst redzēt tikai pēc paša mēģinājuma. To pārbauda serveris (api/exams/answer.js),
// un saskarne (OfficialExams.js) to pašu noteikumu izmanto, lai ieslēgtu pogu.
export const MIN_ATTEMPT_CHARS = 20;
const MIN_DIFFERENT = 5; // "aaaaaaaaaaaaaaaaaaaa" nav mēģinājums

export function isRealAttempt(text) {
  if (typeof text !== 'string') return false;
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length >= MIN_ATTEMPT_CHARS && new Set(clean.toLowerCase().replace(/ /g, '')).size >= MIN_DIFFERENT;
}
