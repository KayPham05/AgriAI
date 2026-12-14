"""Unit tests for .github/scripts/check_migrations.py."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_migrations  # noqa: E402


def _write_migration(directory: Path, mig_id: str, body: str = "// body") -> None:
    (directory / f"{mig_id}.cs").write_text(
        f'[Migration("{mig_id}")]\npublic class M_{mig_id} {{ /* {body} */ }}\n',
        encoding="utf-8",
    )


class TestCheckMigrations(unittest.TestCase):
    def test_detect_delta_added_modified_deleted_and_assets(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "base"
            head = Path(tmp) / "head"
            base.mkdir()
            head.mkdir()
            _write_migration(base, "20261001_Init", "v1")
            _write_migration(base, "20261002_Old", "v1")
            _write_migration(head, "20261001_Init", "v2")
            _write_migration(head, "20261003_New", "v1")
            (head / "20261004_Scaffolded.cs").write_text("public partial class S {}\n", encoding="utf-8")
            (head / "20261004_Scaffolded.Designer.cs").write_text(
                '[Migration("20261004_Scaffolded")]\npartial class S {}\n', encoding="utf-8"
            )

            delta = check_migrations.detect_migration_delta(
                base,
                head,
                [
                    "backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v1.json",
                    "README.md",
                ],
            )
            self.assertEqual(delta["added_ids"], ["20261003_New", "20261004_Scaffolded"])
            self.assertEqual(delta["deleted_existing"], ["20261002_Old"])
            self.assertEqual(delta["modified_existing"], ["20261001_Init"])
            self.assertEqual(
                delta["assets_changed"],
                ["backend/src/AgriVision.Infrastructure/Assets/MedicinePackagingReferences.v1.json"],
            )

    def test_classify_auto_nullable_column_only(self) -> None:
        sql = """\ufeff
        START TRANSACTION;
        ALTER TABLE medicines ADD note text;
        INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
        VALUES ('20261214_Note', '9.0.2');
        COMMIT;
        """
        delta = {"added_ids": ["20261214_Note"], "deleted_existing": [], "modified_existing": [], "assets_changed": []}
        res = check_migrations.classify_sql(sql, delta, apply_ok=True, compat_ok=True)
        self.assertEqual(res["classification"], "AUTO")

    def test_classify_review_for_not_null_ddl_dml_and_assets(self) -> None:
        delta = {"added_ids": ["20261213120000_PendingImageDeletions"], "deleted_existing": [], "modified_existing": [], "assets_changed": []}
        queue_sql = """
        CREATE TABLE pending_image_deletions (id uuid PRIMARY KEY);
        DO $$ BEGIN IF to_regrole('tomari_runtime') IS NOT NULL THEN GRANT SELECT ON pending_image_deletions TO tomari_runtime; END IF; END $$;
        """
        self.assertEqual(check_migrations.classify_sql(queue_sql, delta)["classification"], "REVIEW")

        not_null_sql = "ALTER TABLE medicines ADD code text NOT NULL DEFAULT '';"
        self.assertEqual(check_migrations.classify_sql(not_null_sql, delta)["classification"], "REVIEW")

        med_sql = """
        ALTER TABLE medicines ADD image_key character varying(200);
        UPDATE medicines SET reference_image_url = 'https://example.com/a.jpg' WHERE image_key IS NULL;
        """
        self.assertEqual(check_migrations.classify_sql(med_sql, delta)["classification"], "REVIEW")

        asset_delta = {**delta, "assets_changed": ["backend/src/AgriVision.Infrastructure/Assets/ref.json"]}
        self.assertEqual(check_migrations.classify_sql("ALTER TABLE medicines ADD note text;", asset_delta)["classification"], "REVIEW")

    def test_classify_block_conditions(self) -> None:
        base_delta = {"added_ids": ["20261214_X"], "deleted_existing": [], "modified_existing": [], "assets_changed": []}
        self.assertEqual(check_migrations.classify_sql("BEGIN; COMMIT;", base_delta)["classification"], "BLOCK")
        self.assertEqual(check_migrations.classify_sql("WEIRD_COMMAND foo;", base_delta)["classification"], "BLOCK")
        self.assertEqual(check_migrations.classify_sql("ALTER TABLE t ADD c text;", base_delta, apply_ok=False)["classification"], "BLOCK")
        self.assertEqual(check_migrations.classify_sql("ALTER TABLE t ADD c text;", base_delta, compat_ok=False)["classification"], "BLOCK")

        mod_delta = {**base_delta, "modified_existing": ["20261001_Init"]}
        self.assertEqual(check_migrations.classify_sql("ALTER TABLE t ADD c text;", mod_delta)["classification"], "BLOCK")

    def test_medicine_normalization_matched_unmatched_and_collision(self) -> None:
        res = check_migrations.check_medicine_normalization(
            ["Antracol 70WP", "Antracol-70WP", "Thuoc Moi"],
            ["antracol70wp", "OtherRef"],
        )
        self.assertEqual(res["matched_count"], 1)
        self.assertEqual(res["unmatched_db"], ["Thuoc Moi"])
        self.assertEqual(res["unmatched_ref"], ["OtherRef"])
        self.assertTrue(res["has_collision"])
        self.assertIn("antracol70wp", res["db_collisions"])

    def test_probe_compat_and_render_summary(self) -> None:
        created_profiles: list[dict] = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):  # noqa: A002
                pass

            def do_GET(self):  # noqa: N802
                if self.path == "/api/health":
                    body = {"status": "Healthy", "checks": {"database": "Healthy"}}
                elif self.path == "/api/plants":
                    body = []
                elif self.path == "/api/medicines":
                    body = {"items": [], "totalCount": 0}
                elif self.path == "/api/agricultural-profiles":
                    body = created_profiles
                else:
                    self.send_response(404)
                    self.end_headers()
                    return
                raw = json.dumps(body).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(raw)

            def do_POST(self):  # noqa: N802
                length = int(self.headers.get("Content-Length", "0"))
                _ = self.rfile.read(length)
                if self.path == "/api/auth/register":
                    self.send_response(201)
                    self.end_headers()
                    return
                if self.path == "/api/auth/login":
                    raw = json.dumps({"token": "fake-jwt"}).encode("utf-8")
                    self.send_response(200)
                    self.end_headers()
                    self.wfile.write(raw)
                    return
                if self.path == "/api/agricultural-profiles":
                    item = {"id": "prof-1", "name": "CI Probe Plot"}
                    created_profiles.append(item)
                    raw = json.dumps(item).encode("utf-8")
                    self.send_response(201)
                    self.end_headers()
                    self.wfile.write(raw)
                    return
                self.send_response(404)
                self.end_headers()

            def do_DELETE(self):  # noqa: N802
                if self.path == "/api/agricultural-profiles/prof-1":
                    created_profiles.clear()
                    self.send_response(204)
                    self.end_headers()
                    return
                self.send_response(404)
                self.end_headers()

        srv = HTTPServer(("127.0.0.1", 0), Handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            url = f"http://127.0.0.1:{srv.server_address[1]}"
            compat = check_migrations.probe_compat(url, medicines_names=["Antracol 70WP"], ref_keys=["antracol70wp"])
            self.assertTrue(compat["compat_ok"])
            summary = check_migrations.render_summary({
                "base_sha": "11111111",
                "head_sha": "22222222",
                "apply_ok": True,
                "classification": "REVIEW",
                "reasons": ["Contains 1 REVIEW SQL statement(s)"],
                "delta": {
                    "base_ids": ["m1"],
                    "head_ids": ["m1", "m2"],
                    "added_ids": ["m2"],
                    "assets_changed": [],
                },
                "compat": compat,
            })
            self.assertIn("REVIEW", summary)
            self.assertIn("11111111", summary)
            self.assertIn("[PASS] `health`", summary)
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
