-- AGRI-200 catalog audit for a confirmed PostgreSQL copy.
-- Scope: catalog UUIDs and aggregate history only.

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY;
SET LOCAL statement_timeout = '30s';

SELECT current_database() AS database_name,
       current_setting('server_version') AS postgres_version,
       current_setting('transaction_read_only') AS transaction_read_only;

SELECT max("MigrationId") AS migration_head, count(*) AS applied_migrations
FROM public."__EFMigrationsHistory";

WITH expected (class_index, class_name, plant_name, disease_name) AS (
    VALUES
        (0, 'Ca_chua___Chay_la_som', 'Ca_chua', 'Chay_la_som'),
        (1, 'Ca_chua___Dom_la_Septoria', 'Ca_chua', 'Dom_la_Septoria'),
        (2, 'Ca_chua___Dom_muc_tieu', 'Ca_chua', 'Dom_muc_tieu'),
        (3, 'Ca_chua___Dom_vi_khuan', 'Ca_chua', 'Dom_vi_khuan'),
        (4, 'Ca_chua___Khoe_manh', 'Ca_chua', 'Khoe_manh'),
        (5, 'Ca_chua___Moc_la', 'Ca_chua', 'Moc_la'),
        (6, 'Ca_chua___Moc_suong', 'Ca_chua', 'Moc_suong'),
        (7, 'Ca_chua___Nhen_do', 'Ca_chua', 'Nhen_do'),
        (8, 'Ca_chua___Virus_kham_la', 'Ca_chua', 'Virus_kham_la'),
        (9, 'Ca_chua___Virus_xoan_vang_la', 'Ca_chua', 'Virus_xoan_vang_la'),
        (10, 'Ca_phe___Dom_chay_phoma', 'Ca_phe', 'Dom_chay_phoma')
),
actual AS (
    SELECT pd.class_index, pd.class_name,
           p.name AS plant_name, d.name AS disease_name,
           pd.id AS pair_uuid, p.id AS plant_uuid, d.id AS disease_uuid,
           pd.is_active AS pair_active, p.is_active AS plant_active,
           d.is_active AS disease_active
    FROM public.plant_diseases AS pd
    LEFT JOIN public.plants AS p ON p.id = pd.plant_id
    LEFT JOIN public.diseases AS d ON d.id = pd.disease_id
    WHERE pd.class_index BETWEEN 0 AND 10
       OR pd.class_name IN (SELECT class_name FROM expected)
)
SELECT coalesce(e.class_index, a.class_index) AS class_index,
       e.class_name AS expected_class_name, a.class_name AS actual_class_name,
       a.plant_name, a.disease_name, a.pair_uuid, a.plant_uuid, a.disease_uuid,
       a.pair_active, a.plant_active, a.disease_active,
       CASE
           WHEN e.class_index IS NULL THEN 'unexpected_index'
           WHEN a.pair_uuid IS NULL THEN 'missing'
           WHEN a.class_name IS DISTINCT FROM e.class_name
             OR a.plant_name IS DISTINCT FROM e.plant_name
             OR a.disease_name IS DISTINCT FROM e.disease_name THEN 'mapping_mismatch'
           WHEN e.class_index BETWEEN 0 AND 9
             AND (a.pair_active IS NOT TRUE OR a.plant_active IS NOT TRUE
                  OR a.disease_active IS NOT TRUE) THEN 'inactive_tomato'
           ELSE 'match'
       END AS audit_status
FROM expected AS e
FULL JOIN actual AS a ON a.class_index = e.class_index
ORDER BY class_index NULLS LAST, a.class_name;

WITH catalog_plants AS (
    SELECT pd.id AS pair_id, p.name AS plant_name
    FROM public.plant_diseases AS pd
    JOIN public.plants AS p ON p.id = pd.plant_id
),
history AS (
    SELECT coalesce(nullif(pr.result_snapshot #>> '{predictedPlantDisease,plant,name}', ''),
                    cp.plant_name, '[unresolved]') AS plant_name,
           pr.result_snapshot IS NOT NULL AS has_snapshot
    FROM public.predictions AS pr
    LEFT JOIN catalog_plants AS cp ON cp.pair_id = pr.predicted_plant_disease_id
)
SELECT CASE WHEN grouping(plant_name) = 1 THEN '[total]' ELSE plant_name END AS plant,
       count(*) AS predictions,
       count(*) FILTER (WHERE has_snapshot) AS with_snapshot,
       count(*) FILTER (WHERE NOT has_snapshot) AS without_snapshot
FROM history
GROUP BY GROUPING SETS ((plant_name), ())
ORDER BY grouping(plant_name), plant_name;

-- Unlinked Top-K rows stay visible under [unresolved].
WITH catalog_plants AS (
    SELECT pd.id AS pair_id, p.name AS plant_name
    FROM public.plant_diseases AS pd
    JOIN public.plants AS p ON p.id = pd.plant_id
),
links AS (
    SELECT 'top_k_rows' AS metric, coalesce(cp.plant_name, '[unresolved]') AS plant_name
    FROM public.prediction_details AS detail
    LEFT JOIN catalog_plants AS cp ON cp.pair_id = detail.plant_disease_id
    UNION ALL
    SELECT 'medicine_links', coalesce(cp.plant_name, '[unresolved]')
    FROM public.medicine_uses AS use
    LEFT JOIN catalog_plants AS cp ON cp.pair_id = use.plant_disease_id
    UNION ALL
    SELECT 'knowledge_links', coalesce(cp.plant_name, '[unresolved]')
    FROM public.knowledge_document_plant_diseases AS link
    LEFT JOIN catalog_plants AS cp ON cp.pair_id = link.plant_disease_id
),
metrics (metric) AS (VALUES ('top_k_rows'), ('medicine_links'), ('knowledge_links'))
SELECT m.metric,
       CASE WHEN grouping(l.plant_name) = 1 THEN '[total]' ELSE l.plant_name END AS plant,
       count(l.metric) AS row_count
FROM metrics AS m
LEFT JOIN links AS l ON l.metric = m.metric
GROUP BY GROUPING SETS ((m.metric, l.plant_name), (m.metric))
HAVING grouping(l.plant_name) = 1 OR l.plant_name IS NOT NULL
ORDER BY m.metric, grouping(l.plant_name), l.plant_name;

ROLLBACK;
