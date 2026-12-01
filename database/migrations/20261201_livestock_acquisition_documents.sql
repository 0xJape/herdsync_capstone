ALTER TABLE livestock ADD COLUMN IF NOT EXISTS acquisition_documents JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'livestock' AND column_name = 'acquisition_document_url') THEN
    EXECUTE $sql$
      UPDATE livestock
      SET acquisition_documents = jsonb_build_array(jsonb_build_object('url', acquisition_document_url, 'name', COALESCE(acquisition_document_name, '')))
      WHERE acquisition_document_url IS NOT NULL AND acquisition_documents = '[]'::jsonb
    $sql$;
    EXECUTE 'ALTER TABLE livestock DROP COLUMN acquisition_document_url';
    EXECUTE 'ALTER TABLE livestock DROP COLUMN IF EXISTS acquisition_document_name';
  END IF;
END $mig$;

ALTER TABLE livestock DROP CONSTRAINT IF EXISTS livestock_acquisition_documents_check;
ALTER TABLE livestock ADD CONSTRAINT livestock_acquisition_documents_check CHECK (jsonb_typeof(acquisition_documents) = 'array' AND jsonb_array_length(acquisition_documents) <= 5);
