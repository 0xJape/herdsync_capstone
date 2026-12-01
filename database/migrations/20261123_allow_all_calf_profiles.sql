DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'calving_outcomes'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%stillborn%livestock_id%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE calving_outcomes DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;