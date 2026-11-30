-- Audit history must not be rewritable through the application: reject UPDATE and DELETE on audit_logs.
CREATE FUNCTION "prevent_audit_log_mutation"() RETURNS trigger AS $$
BEGIN
	RAISE EXCEPTION 'audit_logs is append-only (% not allowed)', TG_OP USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "audit_logs_append_only"
	BEFORE UPDATE OR DELETE ON "audit_logs"
	FOR EACH ROW EXECUTE FUNCTION "prevent_audit_log_mutation"();
