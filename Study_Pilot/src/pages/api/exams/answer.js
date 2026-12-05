import { allow, requireUser } from '../../../server/http';
import { openTaskAnswer } from '../../../server/exams';
import { limited } from '../../../server/security';
import { isRealAttempt, needsSolution, MIN_ATTEMPT_CHARS } from '../../../lib/attempt';

// POST { taskId, attempt } -> { answer, solution } atvērtajiem uzdevumiem (atbildes paraugs pēc paša mēģinājuma)
// attempt netiek glabāts; tas tikai apliecina, ka skolēns pats ir mēģinājis.
export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const id = parseInt(req.body?.taskId, 10);
  const r = Number.isInteger(id) && id > 0 && id <= 2147483647 ? await openTaskAnswer(id) : null;
  if (!r) return res.status(404).json({ error: 'Atbildes paraugs nav pieejams' });
  if (!isRealAttempt(req.body?.attempt, r.points)) {
    const text = needsSolution(r.points)
      ? `Vispirms uzraksti savu risinājumu (vismaz ${MIN_ATTEMPT_CHARS} zīmes), tad varēsi salīdzināt ar paraugu.`
      : 'Vispirms uzraksti savu atbildi, tad varēsi salīdzināt ar paraugu.';
    return res.status(400).json({ error: text, code: 'ATTEMPT_REQUIRED' });
  }
  if (limited(res, `answer:${user.id}`, 40, 3600, 'Šajā stundā atbilžu paraugi atvērti 40 reizes. Mēģini pats vai pajautā AI skolotājam.')) return;
  res.status(200).json({ answer: r.answer, solution: r.solution });
}
