-- "Notīrīt datus": datu versija, ar kuru dati pēdējo reizi notīrīti.
-- Eksāmenu mēģinājumus no ierīces ar vecāku versiju serveris vairs nepieņem, lai notīrītais neatgrieztos.
-- Droša atkārtotai palaišanai.
ALTER TABLE users ADD COLUMN IF NOT EXISTS data_cleared_version integer NOT NULL DEFAULT 0;
