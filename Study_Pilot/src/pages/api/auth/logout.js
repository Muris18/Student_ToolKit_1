import { deleteSession, userFromReq } from '../../../server/db';
import { allow } from '../../../server/http';
import { clearSessionCookie, sameOrigin } from '../../../server/cookies';

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Pieprasījums noraidīts (cits izcelsmes avots)', code: 'CSRF' });
  const { user, token } = await userFromReq(req);
  // Veca cilne, kas rāda citu lietotāju, nedrīkst izrakstīt to, kurš pieslēdzies tagad (skat. requireUser)
  const expected = req.headers['x-sp-user'];
  if (user && expected && expected !== String(user.id)) {
    return res.status(409).json({ error: 'Šajā pārlūkā ir pieslēdzies cits konts. Lapa tiks pārlādēta.', code: 'USER_MISMATCH' });
  }
  if (token) await deleteSession(token);
  clearSessionCookie(res);
  res.status(200).json({ ok: true });
}
