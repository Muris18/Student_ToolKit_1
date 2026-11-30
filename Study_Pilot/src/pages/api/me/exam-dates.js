import { allow, requireUser } from '../../../server/http';
import { limited } from '../../../server/security';
import { examOptions, listExamDates, saveExamDate, deleteExamDate, deleteAllExamDates } from '../../../server/examDates';
import { examDateProblem } from '../../../lib/examDates';

// GET    -> { dates: [{ subject, grade, date }], options: [{ subject, grade }] }
// PUT    { subject, grade, date } -> pievieno vai maina datumu
// DELETE { subject, grade } vai { all: true } -> dzēš
// PUT un DELETE atbild ar atjaunoto { dates }
export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PUT', 'DELETE'])) return;
  const user = await requireUser(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    return res.status(200).json({ dates: await listExamDates(user.id), options: await examOptions() });
  }
  if (limited(res, `examdates:${user.id}`, 60, 600)) return;

  const { subject, grade, date, all } = req.body || {};
  if (req.method === 'DELETE' && all === true) {
    await deleteAllExamDates(user.id);
    return res.status(200).json({ dates: [] });
  }
  if (typeof subject !== 'string' || !Number.isInteger(grade)) return res.status(400).json({ error: 'Izvēlies eksāmenu' });

  if (req.method === 'DELETE') {
    await deleteExamDate(user.id, subject, grade);
  } else {
    // Tikai eksāmeni, kuru uzdevumi ir platformā; tā tabulā nenonāk brīvs teksts
    if (!(await examOptions()).some((o) => o.subject === subject && o.grade === grade)) {
      return res.status(400).json({ error: 'Šāda eksāmena platformā nav' });
    }
    const problem = examDateProblem(date);
    if (problem) return res.status(400).json({ error: problem });
    await saveExamDate(user.id, subject, grade, date);
  }
  res.status(200).json({ dates: await listExamDates(user.id) });
}
