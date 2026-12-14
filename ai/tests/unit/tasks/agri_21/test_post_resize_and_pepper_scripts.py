"""Unit tests for post-resize leakage audit/resolution and v1.4 pepper prep scripts."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

from ai.tasks.agri_21.scripts import (
    audit_post_resize_near_duplicates as audit_post,
    check_post_resize_leakage as check_leak,
    prepare_v1_4_pepper as prep_pepper,
    resolve_post_resize_leakage as resolve_post,
)
from ai.tasks.agri_21.scripts.assign_group_ids import MANIFEST_FIELDS, write_csv


def _make_gradient_image(path: Path, *, offset: int = 0, invert: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (32, 32))
    px = img.load()
    for y in range(32):
        for x in range(32):
            val = (x * 7 + y * 5 + offset) % 256
            if invert:
                val = 255 - val
            px[x, y] = (val, val, val)
    img.save(path)


def _manifest_row(
    *,
    image_path: str,
    plant: str,
    condition: str,
    group_id: str,
    split: str,
    phash: str,
    sha256: str = "abc",
    quality_flags: str = "",
) -> dict[str, str]:
    row = {field: "" for field in MANIFEST_FIELDS}
    row.update(
        {
            "image_path": image_path,
            "plant": plant,
            "condition": condition,
            "compound_label": f"{plant}___{condition}",
            "status": "valid",
            "group_id": group_id,
            "split": split,
            "phash": phash,
            "sha256": sha256,
            "quality_flags": quality_flags,
        }
    )
    return row


class PostResizeAndPepperScriptTests(unittest.TestCase):
    def test_prepare_v1_4_pepper_merges_groups_and_guards_errors(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "manifests").mkdir()
            (root / "reports").mkdir()
            (root / "metadata").mkdir()

            rows = [
                _manifest_row(image_path="Ot/A/1.jpg", plant="Ot", condition="A", group_id="g3", split="", phash="0000000000000001", sha256="s1"),
                _manifest_row(image_path="Ot/A/2.jpg", plant="Ot", condition="A", group_id="g2", split="", phash="0000000000000002", sha256="s2"),
                _manifest_row(image_path="Ot/A/3.jpg", plant="Ot", condition="A", group_id="g1", split="", phash="0000000000000003", sha256="s3"),
                _manifest_row(image_path="Ot/A/4.jpg", plant="Ot", condition="A", group_id="g4", split="", phash="0000000000000004", sha256="s4"),
            ]
            write_csv(root / "manifests" / "dataset_manifest.csv", MANIFEST_FIELDS, rows)
            (root / "metadata" / "dataset_version.json").write_text(
                json.dumps({"stage": "initial"}), encoding="utf-8"
            )

            review_fields = ["left_group_id", "right_group_id", "relationship", "similarity_decision"]
            # Cross-label error
            write_csv(
                root / "reports" / "near_duplicate_hamming_similarity_review.csv",
                review_fields,
                [{
                    "left_group_id": "g1", "right_group_id": "g2",
                    "relationship": "cross_label_same_plant",
                    "similarity_decision": "high_confidence_near_duplicate",
                }],
            )
            with self.assertRaises(ValueError):
                prep_pepper.prepare_pepper(root)

            # Valid transitive merge (g3->g2->g1) plus non-high-confidence ignored
            write_csv(
                root / "reports" / "near_duplicate_hamming_similarity_review.csv",
                review_fields,
                [
                    {"left_group_id": "g3", "right_group_id": "g2", "relationship": "same_label", "similarity_decision": "high_confidence_near_duplicate"},
                    {"left_group_id": "g2", "right_group_id": "g1", "relationship": "same_label", "similarity_decision": "high_confidence_near_duplicate"},
                    {"left_group_id": "g1", "right_group_id": "g3", "relationship": "same_label", "similarity_decision": "high_confidence_near_duplicate"},
                    {"left_group_id": "g1", "right_group_id": "g4", "relationship": "same_label", "similarity_decision": "review_manual"},
                ],
            )
            with mock.patch("ai.tasks.agri_21.scripts.prepare_v1_4_pepper.split_dataset_by_group", return_value={"ok": True}):
                result = prep_pepper.prepare_pepper(root)
            self.assertEqual(result, {"ok": True})
            self.assertTrue((root / "reports" / "v1_4_pepper_group_merges.csv").is_file())

            # Existing merge report triggers FileExistsError
            with self.assertRaises(FileExistsError):
                prep_pepper.prepare_pepper(root)

            # Multi-label merged group raises ValueError
            (root / "reports" / "v1_4_pepper_group_merges.csv").unlink()
            bad_rows = [
                _manifest_row(image_path="Ot/A/1.jpg", plant="Ot", condition="A", group_id="g1", split="", phash="1", sha256="s1"),
                _manifest_row(image_path="Ot/B/2.jpg", plant="Ot", condition="B", group_id="g2", split="", phash="2", sha256="s2"),
            ]
            write_csv(root / "manifests" / "dataset_manifest.csv", MANIFEST_FIELDS, bad_rows)
            write_csv(
                root / "reports" / "near_duplicate_hamming_similarity_review.csv",
                review_fields,
                [{"left_group_id": "g1", "right_group_id": "g2", "relationship": "same_label", "similarity_decision": "high_confidence_near_duplicate"}],
            )
            with self.assertRaises(ValueError):
                prep_pepper.prepare_pepper(root)

    def test_check_post_resize_leakage_and_audit_post_resize_near_duplicates(self) -> None:
        self.assertEqual(check_leak.relationship("Ca_chua___A", "Ca_chua___A"), "same_label")
        self.assertEqual(check_leak.relationship("Ca_chua___A", "Ca_chua___B"), "cross_label_same_plant")
        self.assertEqual(check_leak.relationship("Ca_chua___A", "Ot___B"), "cross_plant")
        self.assertEqual(audit_post.relationship("Ca_chua___A", "Ca_chua___A"), "same_label")
        self.assertEqual(audit_post.relationship("Ca_chua___A", "Ca_chua___B"), "cross_label_same_plant")
        self.assertEqual(audit_post.relationship("Ca_chua___A", "Ot___B"), "cross_plant")

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "images").mkdir()
            (root / "manifests").mkdir()
            (root / "reports").mkdir()
            (root / "metadata").mkdir()
            (root / "metadata" / "dataset_version.json").write_text(
                json.dumps({"dataset_version": "v1.4"}), encoding="utf-8"
            )

            # Identical gradient images across splits (same phash + Hamming-1 phash) + inverted image (high MAE) + flat image (low corr)
            _make_gradient_image(root / "images" / "a1.png", offset=0)
            _make_gradient_image(root / "images" / "a2.png", offset=0)
            _make_gradient_image(root / "images" / "a3.png", offset=0)
            _make_gradient_image(root / "images" / "inv.png", offset=0, invert=True)
            Image.new("RGB", (32, 32), color=(128, 128, 128)).save(root / "images" / "flat.png")

            rows = [
                _manifest_row(image_path="a1.png", plant="Ca_chua", condition="A", group_id="g1", split="train", phash="0000000000000000", sha256="s1"),
                _manifest_row(image_path="a2.png", plant="Ca_chua", condition="A", group_id="g2", split="val", phash="0000000000000000", sha256="s2"),
                # Same split as g1 -> skipped by cross-split check, scored by audit_post
                _manifest_row(image_path="a3.png", plant="Ca_chua", condition="A", group_id="g3", split="train", phash="0000000000000001", sha256="s3"),
                # Different content but same phash -> fails MAE threshold
                _manifest_row(image_path="inv.png", plant="Ca_chua", condition="B", group_id="g4", split="test", phash="0000000000000000", sha256="s4"),
                # Same group duplicate in different hash (Hamming 1) -> hits same group guard
                _manifest_row(image_path="a1.png", plant="Ca_chua", condition="A", group_id="g1", split="train", phash="0000000000000001", sha256="s5"),
                # Flat image with Hamming 1 -> fails MAE / correlation
                _manifest_row(image_path="flat.png", plant="Ot", condition="C", group_id="g5", split="val", phash="0000000000000002", sha256="s6"),
            ]
            write_csv(root / "manifests" / "dataset_manifest.csv", MANIFEST_FIELDS, rows)

            # check_post_resize_leakage flags g1/g2 cross-split pair
            leak_summary = check_leak.check_post_resize_leakage(root)
            self.assertFalse(leak_summary["leakage_passed"])
            self.assertGreaterEqual(leak_summary["high_confidence_cross_split_pair_count"], 1)

            with mock.patch.object(sys, "argv", ["check_post_resize_leakage.py", str(root)]):
                check_leak.main()

            # audit_post_resize_near_duplicates finds g1-g2, g1-g3, g2-g3 merge component
            audit_summary = audit_post.audit_post_resize_near_duplicates(root)
            self.assertGreaterEqual(audit_summary["high_confidence_group_pair_count"], 2)
            self.assertGreaterEqual(audit_summary["merge_component_count"], 1)

            with mock.patch.object(sys, "argv", ["audit_post_resize_near_duplicates.py", str(root)]):
                audit_post.main()

    def test_resolve_post_resize_leakage_plan_dry_run_apply_and_guards(self) -> None:
        rows = [
            _manifest_row(image_path="Ca_chua/A/1.png", plant="Ca_chua", condition="A", group_id="g1", split="train", phash="1", sha256="s1"),
            _manifest_row(image_path="Ca_chua/A/2.png", plant="Ca_chua", condition="A", group_id="g2", split="val", phash="2", sha256="s2"),
            _manifest_row(image_path="Ca_chua/A/3.png", plant="Ca_chua", condition="A", group_id="g3", split="test", phash="3", sha256="s3"),
            _manifest_row(image_path="Ca_chua/A/4.png", plant="Ca_chua", condition="A", group_id="g4", split="train", phash="4", sha256="s4"),
            _manifest_row(image_path="Ca_chua/A/5.png", plant="Ca_chua", condition="A", group_id="g5", split="val", phash="5", sha256="s5"),
            _manifest_row(image_path="Ca_chua/A/6.png", plant="Ca_chua", condition="A", group_id="g6", split="test", phash="6", sha256="s6"),
        ]
        # Cross-label error in plan_group_merges
        with self.assertRaises(ValueError):
            resolve_post.plan_group_merges(
                rows,
                [{"left_group_id": "g1", "right_group_id": "g2", "decision": "high_confidence_near_duplicate", "relationship": "cross_plant"}],
            )

        # Component containing mixed labels raises ValueError
        mixed = [dict(rows[0]), dict(rows[1], compound_label="Ca_chua___B", condition="B")]
        with self.assertRaises(ValueError):
            resolve_post.plan_group_merges(
                mixed,
                [{"left_group_id": "g1", "right_group_id": "g2", "decision": "high_confidence_near_duplicate", "relationship": "same_label"}],
            )

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "ds"
            for sub in ("manifests", "reports", "metadata"):
                (root / sub).mkdir(parents=True)
            for name in ("dataset_manifest.csv", "train.csv", "val.csv", "test.csv"):
                write_csv(root / "manifests" / name, MANIFEST_FIELDS, rows)

            review_fields = ["left_group_id", "right_group_id", "left_image_path", "right_image_path", "decision", "relationship"]
            review_rows = [
                {
                    "left_group_id": "g1", "right_group_id": "g2",
                    "left_image_path": "Ca_chua/A/1.png", "right_image_path": "Ca_chua/A/2.png",
                    "decision": "high_confidence_near_duplicate", "relationship": "same_label",
                },
                {
                    "left_group_id": "g2", "right_group_id": "g3",
                    "left_image_path": "Ca_chua/A/2.png", "right_image_path": "Ca_chua/A/3.png",
                    "decision": "high_confidence_near_duplicate", "relationship": "same_label",
                },
                {
                    "left_group_id": "g4", "right_group_id": "g5",
                    "left_image_path": "Ca_chua/A/4.png", "right_image_path": "Ca_chua/A/5.png",
                    "decision": "ignored", "relationship": "same_label",
                },
            ]
            write_csv(root / "reports" / "post_resize_hamming_0_to_5_review.csv", review_fields, review_rows)

            # Wrong stage error
            (root / "metadata" / "dataset_version.json").write_text(json.dumps({"stage": "wrong"}), encoding="utf-8")
            with self.assertRaises(ValueError):
                resolve_post.resolve_post_resize_leakage(root)

            # Valid stage -> dry_run=True
            (root / "metadata" / "dataset_version.json").write_text(
                json.dumps({"stage": "resized_224_letterbox_complete"}), encoding="utf-8"
            )
            dry = resolve_post.resolve_post_resize_leakage(root, dry_run=True)
            self.assertEqual(dry["status"], "dry_run_ok")
            self.assertEqual(dry["groups_merged"], 3)

            # Existing staging guard
            staging = root.parent / f".{root.name}_post_resize_resplit"
            staging.mkdir()
            with self.assertRaises(FileExistsError):
                resolve_post.resolve_post_resize_leakage(root)
            staging.rmdir()

            # Full apply via main() using only high-confidence rows so post-check passes
            write_csv(root / "reports" / "post_resize_hamming_0_to_5_review.csv", review_fields, review_rows[:2])
            with mock.patch.object(sys, "argv", ["resolve_post_resize_leakage.py", str(root), "--seed", "42"]):
                resolve_post.main()
            self.assertTrue((root / "reports" / "step6_backup_before_post_resize_regroup").is_dir())
            self.assertFalse(staging.exists())

            # Existing backup guard
            (root / "metadata" / "dataset_version.json").write_text(
                json.dumps({"stage": "resized_224_letterbox_complete"}), encoding="utf-8"
            )
            with self.assertRaises(FileExistsError):
                resolve_post.resolve_post_resize_leakage(root)


if __name__ == "__main__":
    unittest.main()
