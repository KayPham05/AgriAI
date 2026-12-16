using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261213073000_CatalogReferenceImages")]
public sealed class CatalogReferenceImages : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE plants
            SET image_key = 'bundled/catalog/v1/tomato-plant.jpg'
            WHERE name = 'Ca_chua' AND image_key IS NULL;

            WITH reference_images(class_name, file_name) AS (VALUES
                ('Ca_chua___Chay_la_som', 'tomato-early-blight.jpg'),
                ('Ca_chua___Dom_la_Septoria', 'tomato-septoria.jpg'),
                ('Ca_chua___Dom_muc_tieu', 'tomato-target-spot.jpg'),
                ('Ca_chua___Dom_vi_khuan', 'tomato-bacterial-spot.webp'),
                ('Ca_chua___Khoe_manh', 'tomato-healthy.webp'),
                ('Ca_chua___Moc_la', 'tomato-leaf-mold.jpg'),
                ('Ca_chua___Moc_suong', 'tomato-late-blight.jpg'),
                ('Ca_chua___Nhen_do', 'tomato-spider-mite.jpg'),
                ('Ca_chua___Virus_kham_la', 'tomato-mosaic-virus.jpg'),
                ('Ca_chua___Virus_xoan_vang_la', 'tomato-yellow-leaf-curl.jpg')
            )
            UPDATE diseases AS disease
            SET image_key = 'bundled/catalog/v1/' || reference.file_name
            FROM reference_images AS reference
            JOIN plant_diseases AS pair ON pair.class_name = reference.class_name
            JOIN plants AS plant ON plant.id = pair.plant_id AND plant.name = 'Ca_chua'
            WHERE disease.id = pair.disease_id AND disease.image_key IS NULL
                AND NOT EXISTS (
                    SELECT 1 FROM plant_diseases AS other_pair
                    WHERE other_pair.disease_id = disease.id AND other_pair.plant_id <> plant.id
                );
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE plants SET image_key = NULL WHERE image_key = 'bundled/catalog/v1/tomato-plant.jpg';
            UPDATE diseases SET image_key = NULL WHERE image_key LIKE 'bundled/catalog/v1/tomato-%';
            """);
    }
}
