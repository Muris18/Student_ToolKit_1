-- Eksāmena simulācijas sākums serverī. Eksāmena atbildes un risinājumus atdod tikai pēc sākta un iesniegta darba,
-- tāpēc serveris zina, kad skolēns simulāciju sāka (un kad iesniedza). Atbildes šeit netiek glabātas.
-- Viens ieraksts uz (lietotājs, eksāmens); jauns sākums to pārraksta. Dzēšot kontu vai eksāmenu, rindas tiek izdzēstas līdzi.
-- Droša atkārtošanai. Palaiž: npm run migrate.
CREATE TABLE IF NOT EXISTS exam_sim_starts (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doc_id integer NOT NULL REFERENCES exam_documents(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  minutes smallint NOT NULL DEFAULT 0 CHECK (minutes BETWEEN 0 AND 600), -- 0 = bez laika
  graded_at timestamptz,
  PRIMARY KEY (user_id, doc_id)
);
