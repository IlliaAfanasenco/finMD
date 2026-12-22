-- Receipts and other supporting files, stored in the database so backups include them.
BEGIN;
-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "content" BYTEA NOT NULL,
    "transaction_id" UUID,
    "invoice_id" UUID,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("company_id","id")
);

-- CreateIndex
CREATE INDEX "documents_company_id_registration_id_created_at_idx" ON "documents"("company_id", "registration_id", "created_at");

-- CreateIndex
CREATE INDEX "documents_company_id_transaction_id_idx" ON "documents"("company_id", "transaction_id");

-- CreateIndex
CREATE INDEX "documents_company_id_invoice_id_idx" ON "documents"("company_id", "invoice_id");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_company_id_transaction_id_fkey" FOREIGN KEY ("company_id", "transaction_id") REFERENCES "financial_transactions"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_company_id_invoice_id_fkey" FOREIGN KEY ("company_id", "invoice_id") REFERENCES "invoices"("company_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE documents ADD CONSTRAINT documents_shape_check CHECK (
  btrim(name) <> '' AND size > 0 AND size <= 5242880 AND size = octet_length(content)
  AND sha256 ~ '^[0-9a-f]{64}$' AND version > 0
  AND mime IN ('application/pdf','image/jpeg','image/png','image/webp')
);

-- The file never changes. Only the link to an operation or invoice and the archive flag may.
CREATE FUNCTION guard_document_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version <> OLD.version + 1 OR
     (NEW.company_id,NEW.id,NEW.registration_id,NEW.name,NEW.mime,NEW.size,NEW.sha256,NEW.content,NEW.author_id)
     IS DISTINCT FROM
     (OLD.company_id,OLD.id,OLD.registration_id,OLD.name,OLD.mime,OLD.size,OLD.sha256,OLD.content,OLD.author_id) THEN
    RAISE EXCEPTION 'invalid document change' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_document_update BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION guard_document_update();
CREATE TRIGGER preserve_documents BEFORE DELETE OR TRUNCATE ON documents
  FOR EACH STATEMENT EXECUTE FUNCTION reject_access_audit_rewrite();

COMMIT;
