import { allow, requireUser } from '../../../server/http';
import { openTaskAnswer } from '../../../server/exams';
import { limited } from '../../../server/security';
import { isRealAttempt, MIN_ATTEMPT_CHARS } from '../../../lib/attempt';

// POST { taskId, attempt } -> { answer, solution } atvērtajiem uzdevumiem (atbildes paraugs pēc paša mēģinājuma)
// attempt netiek glabāts; tas tikai apliecina, ka skolēns pats ir mēģinājis.
export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (!isRealAttempt(req.body?.attempt)) {
    return res.status(400).json({ error: `Vispirms uzraksti savu risinājumu (vismaz ${MIN_ATTEMPT_CHARS} zīmes), tad varēsi salīdzināt ar paraugu.`, code: 'ATTEMPT_REQUIRED' });
  }
  if (limited(res, `answer:${user.id}`, 20, 3600, 'Šajā stundā jau apskatīti 20 atbilžu paraugi. Mēģini pats vai pajautā AI skolotājam.')) return;
  const id = parseInt(req.body?.taskId, 10);
  const r = Number.isInteger(id) ? await openTaskAnswer(id) : null;
  if (!r) return res.status(404).json({ error: 'Atbildes paraugs nav pieejams' });
  res.status(200).json(r);
}
