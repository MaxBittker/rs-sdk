-- Logins after the first, as of when the row's level was reached. Only Iron Man boards charge for them.
BEGIN IMMEDIATE;
ALTER TABLE hiscore ADD COLUMN relogs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE hiscore_large ADD COLUMN relogs INTEGER NOT NULL DEFAULT 0;
COMMIT;
