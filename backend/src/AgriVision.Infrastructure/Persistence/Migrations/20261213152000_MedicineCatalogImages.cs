using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261213152000_MedicineCatalogImages")]
public sealed class MedicineCatalogImages : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>("image_key", "medicines", type: "character varying(200)", maxLength: 200, nullable: true);
        migrationBuilder.AddColumn<string>("reference_image_url", "medicines", type: "text", nullable: true);
        migrationBuilder.AddColumn<string>("reference_image_source_url", "medicines", type: "text", nullable: true);

        var referencesJson = MedicinePackagingReferences.ReadVersion1Json();
        migrationBuilder.Sql($$"""
            UPDATE medicines AS medicine
            SET reference_image_url = reference.image_url,
                reference_image_source_url = reference.source_url
            FROM jsonb_to_recordset($packaging${{referencesJson}}$packaging$::jsonb)
                AS reference(product_key text, image_url text, source_url text)
            WHERE regexp_replace(lower(medicine.product_name COLLATE "C"), '[^a-z0-9]', '', 'g') = reference.product_key
                AND medicine.image_key IS NULL AND medicine.reference_image_url IS NULL;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Hold the table lock until the rollback finishes so an upload cannot add a key after the check.
        migrationBuilder.Sql("""
            LOCK TABLE medicines IN ACCESS EXCLUSIVE MODE;
            DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM medicines WHERE image_key IS NOT NULL) THEN
                    RAISE EXCEPTION 'Remove uploaded medicine images through the API before downgrading MedicineCatalogImages.';
                END IF;
            END $$;
            """);
        migrationBuilder.DropColumn("reference_image_source_url", "medicines");
        migrationBuilder.DropColumn("reference_image_url", "medicines");
        migrationBuilder.DropColumn("image_key", "medicines");
    }
}
