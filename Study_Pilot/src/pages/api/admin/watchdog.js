import { query } from '../../../server/db';
import { allow, requireAdmin } from '../../../server/http';
import { telegramEnabled, watchdogEnabled } from '../../../server/watchdog';

const STATUSES = ['new', 'ignored', 'resolved', 'fix_ready', 'fix_failed'];

// Administratoram: pēdējie watchdog ieraksti (kļūdas un problēmas) un statusa maiņa
export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PATCH'])) return;
  if (!(await requireAdmin(req, res))) return;
  if (req.method === 'PATCH') {
    const id = parseInt(req.body?.id, 10);
    const status = req.body?.status;
    if (!(id > 0) || !STATUSES.includes(status)) return res.status(400).json({ error: 'Nederīgi dati' });
    const r = await query('UPDATE watchdog_events SET status = $2 WHERE id = $1', [id, status]);
    if (!r.rowCount) return res.status(404).json({ error: 'Ieraksts nav atrasts' });
    return res.status(200).json({ ok: true });
  }
  const events = (await query(
    `SELECT id, source, severity, message, explanation, fixable, count, status, fix_branch, fix_summary, first_seen, last_seen
     FROM watchdog_events ORDER BY (status IN ('new','fixing')) DESC, last_seen DESC LIMIT 100`
  )).rows;
  res.status(200).json({ enabled: watchdogEnabled(), telegram: telegramEnabled(), events });
}
