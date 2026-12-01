ALTER TABLE livestock ADD COLUMN IF NOT EXISTS slaughter_date DATE;
ALTER TABLE livestock ADD COLUMN IF NOT EXISTS slaughter_reason TEXT;
ALTER TABLE livestock DROP CONSTRAINT IF EXISTS livestock_status_check;
ALTER TABLE livestock ADD CONSTRAINT livestock_status_check CHECK (status IN ('active', 'sold', 'culled', 'deceased', 'slaughtered', 'transferred_out'));
