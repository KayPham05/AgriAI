using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261215140000_AdditionalMedicinePackagingImagesV3")]
public sealed class AdditionalMedicinePackagingImagesV3 : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        var referencesJson = MedicinePackagingReferences.ReadVersion3Json();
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
        var referencesJson = MedicinePackagingReferences.ReadVersion3Json();
        migrationBuilder.Sql($$"""
            UPDATE medicines AS medicine
            SET reference_image_url = NULL,
                reference_image_source_url = NULL
            FROM jsonb_to_recordset($packaging${{referencesJson}}$packaging$::jsonb)
                AS reference(product_key text, image_url text, source_url text)
            WHERE regexp_replace(lower(medicine.product_name COLLATE "C"), '[^a-z0-9]', '', 'g') = reference.product_key
                AND medicine.image_key IS NULL
                AND medicine.reference_image_url = reference.image_url
                AND medicine.reference_image_source_url = reference.source_url;
            """);
    }
}
