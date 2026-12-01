ALTER TABLE livestock ADD COLUMN IF NOT EXISTS death_type VARCHAR(30);
ALTER TABLE livestock DROP CONSTRAINT IF EXISTS livestock_death_type_check;
ALTER TABLE livestock ADD CONSTRAINT livestock_death_type_check CHECK (death_type IS NULL OR death_type = 'neonatal_death');
