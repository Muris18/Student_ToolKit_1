-- Indekss uz doc_id: dzēšot eksāmenu, ON DELETE CASCADE neskenē visu exam_sim_starts tabulu.
-- Droša atkārtošanai. Palaiž: npm run migrate.
CREATE INDEX IF NOT EXISTS exam_sim_starts_doc_idx ON exam_sim_starts (doc_id);
