using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261213120000_PendingImageDeletions")]
public sealed class PendingImageDeletions : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Independent of prediction lifetime. Only the worker may acknowledge jobs.
        migrationBuilder.Sql("""
            CREATE TABLE pending_image_deletions (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                target varchar(320) NOT NULL,
                object_key varchar(200) NOT NULL,
                owner_id uuid NOT NULL,
                prediction_id uuid NOT NULL,
                image_id uuid NOT NULL,
                reason text NOT NULL CHECK (reason IN ('history','admin','expiry')),
                created_at timestamptz NOT NULL DEFAULT now(),
                status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','leased','blocked')),
                attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 6),
                next_attempt timestamptz NOT NULL DEFAULT now(),
                lease_token uuid,
                lease_until timestamptz,
                last_error varchar(40),
                UNIQUE(target, object_key),
                CHECK ((status = 'leased') = (lease_token IS NOT NULL)),
                CHECK ((status = 'leased') = (lease_until IS NOT NULL))
            );
            CREATE INDEX ix_image_deletions_due ON pending_image_deletions
                (next_attempt, id) WHERE status <> 'blocked';

            DO $$
            BEGIN
                IF to_regrole('tomari_runtime') IS NOT NULL THEN
                    REVOKE ALL ON pending_image_deletions FROM tomari_runtime;
                    GRANT INSERT(target, object_key, owner_id, prediction_id, image_id, reason),
                          SELECT(target, object_key, owner_id, prediction_id, image_id)
                        ON pending_image_deletions TO tomari_runtime;
                END IF;
                IF to_regrole('tomari_cleanup') IS NOT NULL THEN
                    REVOKE ALL ON pending_image_deletions FROM tomari_cleanup;
                    GRANT SELECT, DELETE, UPDATE(status, attempts, next_attempt, lease_token, lease_until, last_error),
                          INSERT(target, object_key, owner_id, prediction_id, image_id, reason)
                        ON pending_image_deletions TO tomari_cleanup;
                END IF;
            END $$;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("This migration is forward-only. Preserve pending image deletions during application rollback.");
}
