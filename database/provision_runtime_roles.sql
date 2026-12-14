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
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'agrivision_runtime') THEN
        CREATE ROLE agrivision_runtime NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'agrivision_backup') THEN
        CREATE ROLE agrivision_backup NOLOGIN;
    END IF;
    IF EXISTS (
        SELECT FROM pg_roles r
        WHERE r.rolname IN ('agrivision_runtime', 'agrivision_backup')
        AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls
             OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid))
    ) THEN
        RAISE EXCEPTION 'A proposed application role already has elevated privileges or memberships';
    END IF;
END
$$;

-- The default PUBLIC TEMP privilege would otherwise allow either login to create tables.
REVOKE TEMPORARY ON DATABASE agrivision_db FROM PUBLIC;
GRANT TEMPORARY ON DATABASE agrivision_db TO CURRENT_USER;
GRANT CONNECT ON DATABASE agrivision_db TO agrivision_runtime, agrivision_backup;
GRANT USAGE ON SCHEMA public TO agrivision_runtime, agrivision_backup;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO agrivision_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO agrivision_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO agrivision_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO agrivision_backup;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO agrivision_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO agrivision_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO agrivision_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO agrivision_backup;

DO $$
BEGIN
    IF to_regclass('public."__EFMigrationsHistory"') IS NOT NULL THEN
        REVOKE INSERT, UPDATE, DELETE ON TABLE public."__EFMigrationsHistory" FROM agrivision_runtime;
    END IF;
    IF EXISTS (
        SELECT FROM pg_roles r
        WHERE r.rolname IN ('agrivision_runtime', 'agrivision_backup')
        AND (has_schema_privilege(r.rolname, 'public', 'CREATE')
             OR has_database_privilege(r.rolname, current_database(), 'CREATE')
             OR has_database_privilege(r.rolname, current_database(), 'TEMPORARY')
             OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                        WHERE n.nspname = 'public' AND c.relowner = r.oid))
    ) THEN
        RAISE EXCEPTION 'A proposed application role can create or owns application objects';
    END IF;
END
$$;

COMMIT;
