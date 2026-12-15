\set ON_ERROR_STOP on
BEGIN;

-- Run as the current schema and migration owner, after an independently verified backup.
DO $$
BEGIN
    IF current_database() <> 'agrivision_db' THEN
        RAISE EXCEPTION 'Connect to agrivision_db before provisioning application roles';
    END IF;
    IF (SELECT pg_get_userbyid(relowner) FROM pg_class
        WHERE oid = to_regclass('public."__EFMigrationsHistory"')) IS DISTINCT FROM current_user THEN
        RAISE EXCEPTION 'Run as the owner of the existing EF migration history';
    END IF;
    IF (SELECT count(*) FROM pg_roles
        WHERE rolname IN ('tomari_runtime', 'tomari_backup', 'tomari_cleanup') AND rolcanlogin) <> 3 THEN
        RAISE EXCEPTION 'Existing SEC-09A service logins required';
    END IF;
    IF NOT EXISTS (SELECT FROM public."__EFMigrationsHistory"
                   WHERE "MigrationId" = '20261213152000_MedicineCatalogImages') THEN
        RAISE EXCEPTION 'MedicineCatalogImages required';
    END IF;
    IF EXISTS (
        SELECT FROM pg_roles r
        WHERE r.rolname IN ('tomari_runtime', 'tomari_backup', 'tomari_cleanup')
        AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls
             OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid))
    ) THEN
        RAISE EXCEPTION 'An SEC-09A role already has elevated privileges or memberships';
    END IF;
    IF EXISTS (
        SELECT FROM pg_roles r
        WHERE r.rolname IN ('tomari_runtime', 'tomari_backup', 'tomari_cleanup')
        AND (has_schema_privilege(r.rolname, 'public', 'CREATE')
             OR has_database_privilege(r.rolname, current_database(), 'CREATE')
             OR has_database_privilege(r.rolname, current_database(), 'TEMPORARY')
             OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                        WHERE n.nspname = 'public' AND c.relowner = r.oid))
    ) THEN
        RAISE EXCEPTION 'An SEC-09A role can create or owns application objects';
    END IF;
END
$$;

-- Preserve the accepted runtime, backup and queue ACLs. Both cleanup paths check references.
GRANT SELECT (image_key) ON public.medicines TO tomari_cleanup;

COMMIT;
