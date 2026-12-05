import { allow, requireUser } from '../../../server/http';
import { limited } from '../../../server/security';
import { startSimulation } from '../../../server/examSim';

// POST { docId, minutes, fresh } -> { ok: true }
// Skolēns sāk eksāmena simulāciju (fresh) vai pārlūkā jau sākta simulācija tiek ierakstīta serverī (bez fresh).
export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (limited(res, `simstart:${user.id}`, 30, 3600, 'Pārāk daudz simulāciju stundas laikā. Pagaidi mazliet.')) return;
  const docId = req.body?.docId;
  const minutes = req.body?.minutes;
  if (!Number.isInteger(docId) || docId < 1 || docId > 2147483647) return res.status(400).json({ error: 'Nav norādīts eksāmens' });
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 600) return res.status(400).json({ error: 'Nederīgs simulācijas laiks' });
  if (!(await startSimulation(user.id, docId, minutes, req.body?.fresh === true))) return res.status(404).json({ error: 'Eksāmens nav atrasts' });
  res.status(200).json({ ok: true });
}
