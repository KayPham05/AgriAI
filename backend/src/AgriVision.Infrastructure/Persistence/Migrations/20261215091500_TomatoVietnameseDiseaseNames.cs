using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

/// <summary>
/// AGRI-219: Normalize legacy unaccented dataset v1.4 tomato disease display names
/// (seeded as replace(condition_key, '_', ' ')) to standard accented Vietnamese.
/// Rows that an admin already edited to a custom display name are left untouched.
/// </summary>
[DbContext(typeof(AppDbContext))]
[Migration("20261215091500_TomatoVietnameseDiseaseNames")]
public sealed class TomatoVietnameseDiseaseNames : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE diseases AS d
            SET vietnamese_name = v.display_name,
                updated_at = now()
            FROM (VALUES
                ('Chay_la_som', 'Cháy lá sớm'),
                ('Dom_la_Septoria', 'Đốm lá Septoria'),
                ('Dom_muc_tieu', 'Đốm mục tiêu'),
                ('Dom_vi_khuan', 'Đốm vi khuẩn'),
                ('Moc_la', 'Mốc lá'),
                ('Moc_suong', 'Mốc sương (Sương mai)'),
                ('Nhen_do', 'Nhện đỏ'),
                ('Virus_kham_la', 'Virus khảm lá (ToMV)'),
                ('Virus_xoan_vang_la', 'Virus xoăn vàng lá (TYLCV)')
            ) AS v(condition_key, display_name)
            WHERE d.name = v.condition_key
              AND (
                  d.vietnamese_name IS NULL
                  OR btrim(d.vietnamese_name) = ''
                  OR d.vietnamese_name = d.name
                  OR d.vietnamese_name = replace(d.name, '_', ' ')
              );
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            UPDATE diseases AS d
            SET vietnamese_name = replace(d.name, '_', ' '),
                updated_at = now()
            FROM (VALUES
                ('Chay_la_som', 'Cháy lá sớm'),
                ('Dom_la_Septoria', 'Đốm lá Septoria'),
                ('Dom_muc_tieu', 'Đốm mục tiêu'),
                ('Dom_vi_khuan', 'Đốm vi khuẩn'),
                ('Moc_la', 'Mốc lá'),
                ('Moc_suong', 'Mốc sương (Sương mai)'),
                ('Nhen_do', 'Nhện đỏ'),
                ('Virus_kham_la', 'Virus khảm lá (ToMV)'),
                ('Virus_xoan_vang_la', 'Virus xoăn vàng lá (TYLCV)')
            ) AS v(condition_key, display_name)
            WHERE d.name = v.condition_key
              AND d.vietnamese_name = v.display_name;
            """);
    }
}
