import { allow, requireUser } from '../../../server/http';
import { lastExamPractice } from '../../../server/exams';

// GET -> { lastExam: { docId, title, at } | null } sākumlapas kartei "Turpini, kur apstājies"
export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  res.status(200).json({ lastExam: await lastExamPractice(user.id) });
}
