// Skolēna valsts eksāmenu datumi (tabula user_exam_dates). Katrs vaicājums ir ierobežots ar user_id.
// Izmanto: src/pages/api/me/exam-dates.js. Datu eksports: exportUser (src/server/db.js).
import { query } from './db';

// Priekšmeti un klases, kuriem platformā ir valsts eksāmenu uzdevumi
export async function examOptions() {
  const { rows } = await query('SELECT DISTINCT subject, grade FROM exam_documents ORDER BY grade, subject');
  return rows.map((r) => ({ subject: r.subject, grade: Number(r.grade) }));
}

export async function listExamDates(userId) {
  const { rows } = await query(
    "SELECT subject, grade, to_char(exam_date, 'YYYY-MM-DD') AS date FROM user_exam_dates WHERE user_id = $1 ORDER BY exam_date, subject",
    [userId]
  );
  return rows.map((r) => ({ subject: r.subject, grade: Number(r.grade), date: r.date }));
}

export const saveExamDate = (userId, subject, grade, date) =>
  query(
    `INSERT INTO user_exam_dates (user_id, subject, grade, exam_date) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, subject, grade) DO UPDATE SET exam_date = EXCLUDED.exam_date, updated_at = now()`,
    [userId, subject, grade, date]
  );

export const deleteExamDate = (userId, subject, grade) =>
  query('DELETE FROM user_exam_dates WHERE user_id = $1 AND subject = $2 AND grade = $3', [userId, subject, grade]);

export const deleteAllExamDates = (userId) => query('DELETE FROM user_exam_dates WHERE user_id = $1', [userId]);
