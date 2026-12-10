-- Watchdog: servera kļūdu un problēmu žurnāls. Viena rinda uz katru atšķirīgu kļūdu (pirkstu nospiedums), atkārtojumi tiek skaitīti.
-- Teksti ir notīrīti no e-pastiem, žetoniem un ID pirms ierakstīšanas (skat. src/lib/watchdogText.js); ieraksti netiek saistīti ar lietotājiem. Tīrīšana nav pilnīga, tāpēc termiņš ir 30 dienas (skat. cleanup() un privacy.md 6. sadaļu).
-- Droša atkārtošanai. Palaiž: npm run migrate.
CREATE TABLE IF NOT EXISTS watchdog_events (
  id bigserial PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE,
  source text NOT NULL,
  severity text NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  message text NOT NULL,
  stack text NOT NULL DEFAULT '',
  explanation text,
  fixable boolean NOT NULL DEFAULT false,
  count integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'fixing', 'fix_ready', 'fix_failed', 'ignored', 'resolved')),
  fix_branch text,
  fix_summary text,
  fix_attempts smallint NOT NULL DEFAULT 0,
  fix_at timestamptz,
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  last_alert_at timestamptz
);
CREATE INDEX IF NOT EXISTS watchdog_events_last_seen_idx ON watchdog_events (last_seen DESC);
CREATE INDEX IF NOT EXISTS watchdog_events_status_idx ON watchdog_events (status) WHERE status IN ('new', 'fixing');
