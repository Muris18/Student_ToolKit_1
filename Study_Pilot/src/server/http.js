import { userFromReq, db, maybeCleanup } from './db';
import { clearSessionCookie, setSessionCookie, sameOrigin } from './cookies';

export function allow(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  res.status(405).json({ error: 'Metode nav atļauta' });
  return false;
}

// Atgriež lietotāju vai nosūta 401 un atgriež null
export async function requireUser(req, res) {
  maybeCleanup(); // beigušās sesijas un neaktīvie konti, ne biežāk kā reizi 6 h
  const { user, token, via } = await userFromReq(req);
  if (!user) {
    // Nederīga sīkdatne tiek notīrīta, lai pārlūks to vairs nesūta
    if (via === 'cookie') clearSessionCookie(res);
    res.status(401).json({ error: 'Nav pieslēgts', bootId: db.bootId });
    return null;
  }
  // CSRF: pieprasījumi ar sīkdatni, kas maina datus, drīkst nākt tikai no šīs pašas vietnes
  if (via === 'cookie' && !sameOrigin(req)) {
    res.status(403).json({ error: 'Pieprasījums noraidīts (cits izcelsmes avots)', code: 'CSRF' });
    return null;
  }
  // Vairākas cilnes: klients galvenē x-sp-user sūta, kuru lietotāju tas rāda. Ja sīkdatne tikmēr pieder citam
  // (cits pieslēdzās citā cilnē), pieprasījumu noraida, pirms kaut kas tiek ierakstīts.
  const expected = req.headers['x-sp-user'];
  if (expected && expected !== String(user.id)) {
    res.status(409).json({ error: 'Šajā pārlūkā ir pieslēdzies cits konts. Lapa tiks pārlādēta.', code: 'USER_MISMATCH' });
    return null;
  }
  // Vecā sesija no localStorage (Bearer): pārceļ uz HttpOnly sīkdatni; lietotne pēc tam izdzēš žetonu no pārlūka
  if (via === 'bearer' && req.method === 'GET') setSessionCookie(res, token);
  return user;
}

// Tikai administratoriem: citādi 403
export async function requireAdmin(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Nav piekļuves' });
    return null;
  }
  return user;
}
