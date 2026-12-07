using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriVision.Infrastructure.Persistence.Migrations;

/// <summary>
/// AGRI-200: the product diagnoses tomato only, so the other nine dataset v1.4 plants and the pairs,
/// medicine uses and document links attached to them are removed. Their diseases, and dataset diseases an
/// earlier admin plant deletion left without pairs, are removed only when no remaining pair uses them:
/// Dom_vi_khuan and Khoe_manh stay because tomato still uses them.
/// </summary>
[DbContext(typeof(AppDbContext))]
[Migration("20261206110000_TomatoOnlyCatalog")]
public sealed class TomatoOnlyCatalog : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DO $$
            DECLARE
                plant_ids uuid[];
                pair_ids uuid[];
                disease_ids uuid[];
                orphan_ids uuid[];
                medicine_ids uuid[];
                approved_doc_ids uuid[];
                public_doc_ids uuid[];
            BEGIN
                SET LOCAL lock_timeout = '15s';
                LOCK TABLE plants, diseases, plant_diseases, medicines, medicine_uses, knowledge_documents,
                    knowledge_document_plant_diseases, predictions, prediction_details IN SHARE ROW EXCLUSIVE MODE;

                -- Only the nine dataset plants; plants an admin added by hand are never touched.
                SELECT COALESCE(array_agg(id), '{}') INTO plant_ids FROM plants
                WHERE name IN ('Ca_phe', 'Cam', 'Che', 'Lua', 'Ngo', 'Nho', 'Ot', 'Sau_rieng', 'Xoai');
                SELECT COALESCE(array_agg(id), '{}'), COALESCE(array_agg(DISTINCT disease_id), '{}')
                INTO pair_ids, disease_ids FROM plant_diseases WHERE plant_id = ANY(plant_ids);
                -- A disease is removed only when no remaining pair uses it. Deleting a plant in the admin
                -- catalog keeps its diseases, so dataset diseases no tomato class uses are also matched by
                -- name: one may have lost its last pair before this migration. Diseases with other names, and
                -- dataset diseases an admin attached to a hand-made plant, stay.
                SELECT COALESCE(array_agg(d.id), '{}') INTO orphan_ids FROM diseases d
                WHERE (d.id = ANY(disease_ids) OR d.name IN (
                        'Dom_chay_phoma', 'Dom_la_cercospora', 'Gi_sat', 'Sau_duc_la', 'Loet_vi_khuan',
                        'Mac_nhieu_benh_cung_luc', 'Vang_la_thieu_dinh_duong', 'Chay_la_nau', 'Dom_la_do', 'Dom_tao',
                        'Than_thu', 'Bac_la_lua', 'Chay_la', 'Dom_nau', 'Dom_than_la', 'Sau_gai_an_la', 'Thoi_chop_la',
                        'Vang_lui', 'Dom_la_xam', 'Esca', 'Thoi_den', 'Phan_trang', 'Thieu_dinh_duong', 'Virus_xoan_la',
                        'Dom_la_phomopsis', 'Ray_gay_hai', 'bo_cat_la', 'bo_hong', 'bo_xit', 'kho_canh', 'khoe_manh',
                        'loet_vi_khuan', 'phan_trang', 'than_thu'))
                  AND NOT EXISTS (SELECT 1 FROM plant_diseases pd WHERE pd.disease_id = d.id AND NOT (pd.id = ANY(pair_ids)));

                -- Stored photos need an explicit R2 cleanup, which SQL cannot do.
                IF EXISTS (SELECT 1 FROM plants WHERE id = ANY(plant_ids) AND image_key IS NOT NULL)
                    OR EXISTS (SELECT 1 FROM diseases WHERE id = ANY(orphan_ids) AND image_key IS NOT NULL) THEN
                    RAISE EXCEPTION 'TomatoOnlyCatalog stopped: a plant or disease to be removed has a stored image. Delete it from the admin catalog first so the image is retired.';
                END IF;

                -- History stays readable only through its snapshot once the catalog rows are gone, so the
                -- snapshot must carry the plant and disease names the history page shows (not just be non-NULL).
                IF EXISTS (
                    -- Every Top-K row on a removed pair must also be written in the snapshot.
                    SELECT 1 FROM prediction_details d JOIN predictions p ON p.id = d.prediction_id
                    WHERE d.plant_disease_id = ANY(pair_ids)
                      AND NOT EXISTS (
                          SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.result_snapshot -> 'predictionDetails') = 'array'
                                                                  THEN p.result_snapshot -> 'predictionDetails' ELSE '[]'::jsonb END) e
                          WHERE e #>> '{plantDisease,id}' = d.plant_disease_id::text
                            AND jsonb_typeof(e #> '{plantDisease,plant,name}') = 'string'
                            AND jsonb_typeof(e #> '{plantDisease,disease,name}') = 'string')
                ) OR EXISTS (
                    SELECT 1 FROM predictions p
                    WHERE (p.result_snapshot IS NULL
                           OR jsonb_typeof(p.result_snapshot #> '{predictedPlantDisease,plant,name}') IS DISTINCT FROM 'string'
                           OR jsonb_typeof(p.result_snapshot #> '{predictedPlantDisease,disease,name}') IS DISTINCT FROM 'string')
                      AND (p.predicted_plant_disease_id = ANY(pair_ids)
                        OR EXISTS (SELECT 1 FROM prediction_details d WHERE d.prediction_id = p.id AND d.plant_disease_id = ANY(pair_ids)))) THEN
                    RAISE EXCEPTION 'TomatoOnlyCatalog stopped: a prediction on a removed plant has no usable result snapshot. Delete that plant from the admin catalog first so the history is preserved.';
                END IF;

                -- Dropping a link sends its document back to review (trigger). Documents that keep a tomato
                -- link were not changed in content, so they get their review state back afterwards.
                SELECT COALESCE(array_agg(d.id) FILTER (WHERE d.is_approved), '{}'),
                       COALESCE(array_agg(d.id) FILTER (WHERE d.is_public), '{}')
                INTO approved_doc_ids, public_doc_ids
                FROM knowledge_documents d
                WHERE EXISTS (SELECT 1 FROM knowledge_document_plant_diseases l
                              WHERE l.knowledge_document_id = d.id AND l.plant_disease_id = ANY(pair_ids))
                  AND EXISTS (SELECT 1 FROM knowledge_document_plant_diseases l
                              WHERE l.knowledge_document_id = d.id AND NOT (l.plant_disease_id = ANY(pair_ids)));

                WITH removed AS (DELETE FROM medicine_uses WHERE plant_disease_id = ANY(pair_ids) RETURNING medicine_id)
                SELECT COALESCE(array_agg(DISTINCT medicine_id), '{}') INTO medicine_ids FROM removed;
                -- A public medicine without any use would have no place to be recommended.
                UPDATE medicines m SET is_public = false, updated_at = clock_timestamp()
                WHERE m.id = ANY(medicine_ids) AND m.is_public
                  AND NOT EXISTS (SELECT 1 FROM medicine_uses u WHERE u.medicine_id = m.id);

                DELETE FROM knowledge_document_plant_diseases WHERE plant_disease_id = ANY(pair_ids);
                UPDATE knowledge_documents
                SET is_approved = (id = ANY(approved_doc_ids)), is_public = (id = ANY(public_doc_ids))
                WHERE id = ANY(approved_doc_ids) OR id = ANY(public_doc_ids);
                DELETE FROM plant_diseases WHERE id = ANY(pair_ids);
                DELETE FROM plants WHERE id = ANY(plant_ids);
                DELETE FROM diseases WHERE id = ANY(orphan_ids);
            END $$;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("TomatoOnlyCatalog is forward-only. Restore a backup to bring the removed plants back.");
}
