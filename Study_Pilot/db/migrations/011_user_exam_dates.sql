-- Skolēna valsts eksāmenu datumi (atpakaļskaitīšanai sākumlapā; vēlāk arī personīgajam plānam).
-- Viens datums uz (lietotājs, priekšmets, klase). Dzēšot kontu, rindas tiek izdzēstas līdzi.
-- Droša atkārtošanai. Palaiž: npm run migrate.
CREATE TABLE IF NOT EXISTS user_exam_dates (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 80),
  grade smallint NOT NULL CHECK (grade BETWEEN 1 AND 12),
  exam_date date NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subject, grade)
);
