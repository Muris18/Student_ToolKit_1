// Eksāmena simulācijas sākums serverī (tabula exam_sim_starts). Izmanto: api/exams/sim-start.js un api/exams/grade.js.
// Atbildes un risinājumus atdod tikai tad, ja skolēns simulāciju ir sācis un pagājis pietiekams laiks, tāpēc tās
// nevar iegūt, vienkārši pieprasot vērtēšanu bez simulācijas.
import { query } from './db';

export const MIN_WAIT_SECONDS = 120; // vismaz tik ilgi pēc sākuma
export const MIN_WAIT_SHARE = 0.1; // vai 10% no simulācijas laika, ja tas ir ilgāk
export const REGRADE_WINDOW = '30 minutes'; // pēc iesniegšanas to pašu vērtējumu drīkst pieprasīt vēlreiz (ja atbilde pazuda)

export const waitSeconds = (minutes) => Math.max(MIN_WAIT_SECONDS, Math.round(minutes * 60 * MIN_WAIT_SHARE));

// Sāk simulāciju. fresh: jauns mēģinājums (atiestata sākumu un iesniegšanu); citādi tikai ieraksta, ja vēl nav
// (pārlūkā jau sākta simulācija pēc jaunināšanas). Atgriež false, ja eksāmena nav.
export async function startSimulation(userId, docId, minutes, fresh) {
  const m = Number.isInteger(minutes) ? Math.min(600, Math.max(0, minutes)) : 0;
  // Viens vaicājums: ja eksāmena nav (arī izdzēsts pa to laiku), nekas netiek ierakstīts
  const r = await query(
    `INSERT INTO exam_sim_starts (user_id, doc_id, minutes) SELECT $1, id, $3 FROM exam_documents WHERE id = $2
     ON CONFLICT (user_id, doc_id) DO ${fresh ? 'UPDATE SET started_at = now(), minutes = EXCLUDED.minutes, graded_at = NULL' : 'NOTHING'}
     RETURNING 1`,
    [userId, docId, m]
  );
  if (r.rows.length) return true;
  // Nav ierakstīts: vai nu eksāmena nav, vai (bez fresh) sākums jau ir
  return (await query('SELECT 1 FROM exam_documents WHERE id = $1', [docId])).rows.length > 0;
}

// AI vērtēšana (pašvērtējuma solis) notiek pēc iesniegšanas: tikai lasa, neko neatzīmē. Derīga 24 stundas pēc iesniegšanas.
export async function hasSubmitted(userId, docId) {
  const { rows } = await query(
    "SELECT 1 FROM exam_sim_starts WHERE user_id = $1 AND doc_id = $2 AND graded_at > now() - interval '24 hours'",
    [userId, docId]
  );
  return rows.length > 0;
}

// Vai drīkst iesniegt (un saņemt atbildes). Atļaujas pārbaude un iesniegšanas atzīme ir viens atomārs vaicājums.
// Atgriež { ok: true } vai { ok: false, code, wait? }: SIM_NOT_STARTED, SIM_TOO_EARLY (wait sekundēs), SIM_FINISHED.
export async function allowGrading(userId, docId) {
  const allowed = await query(
    `UPDATE exam_sim_starts SET graded_at = COALESCE(graded_at, now())
     WHERE user_id = $1 AND doc_id = $2
       AND now() >= started_at + make_interval(secs => GREATEST($3::int, round(minutes * 60 * $4::numeric)::int))
       AND (graded_at IS NULL OR graded_at > now() - $5::interval)
     RETURNING 1`,
    [userId, docId, MIN_WAIT_SECONDS, MIN_WAIT_SHARE, REGRADE_WINDOW]
  );
  if (allowed.rows.length) return { ok: true };
  const row = (await query(
    'SELECT minutes, extract(epoch FROM now() - started_at)::int AS elapsed FROM exam_sim_starts WHERE user_id = $1 AND doc_id = $2',
    [userId, docId]
  )).rows[0];
  if (!row) return { ok: false, code: 'SIM_NOT_STARTED' };
  const need = waitSeconds(row.minutes) - row.elapsed;
  if (need > 0) return { ok: false, code: 'SIM_TOO_EARLY', wait: need };
  return { ok: false, code: 'SIM_FINISHED' };
}
