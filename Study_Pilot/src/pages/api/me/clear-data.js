import { allow, requireUser } from '../../../server/http';
import { limited } from '../../../server/security';
import { clearUserData } from '../../../server/db';

// POST -> "Notīrīt datus": dzēš visus mācību datus, kontu patur. Atbild ar jauno datu versiju.
export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  if (limited(res, `cleardata:${user.id}`, 10, 600)) return;
  res.status(200).json({ dataVersion: await clearUserData(user.id) });
}
