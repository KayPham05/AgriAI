"""Verify the Android manifest and embedded API origin before handing out a staging APK."""

import argparse
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]


def verify(apk: Path, aapt: str) -> None:
    expo = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))["expo"]
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    if expo["version"] != package["version"]:
        raise SystemExit("Expo and package.json versions differ")

    with ZipFile(apk) as archive:
        bundle = archive.read("assets/index.android.bundle")
    if b"https://staging.tomari.id.vn" not in bundle or b"https://tomari.id.vn" in bundle:
        raise SystemExit("Expected the staging origin and no production origin in the JS bundle")

    manifest = subprocess.check_output([aapt, "dump", "badging", str(apk)], encoding="utf-8")
    expected = [
        "package: name='com.agrivision.mobile.dev'",
        f"versionName='{expo['version']}'",
        f"versionCode='{expo['android']['versionCode']}'",
        "application-label:'AgriVision Staging'",
    ]
    for value in expected:
        if value not in manifest:
            raise SystemExit(f"Missing Android metadata: {value}")
    print(f"Staging origin and Android metadata verified for {apk.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--aapt", default="aapt", help="Android SDK build-tools aapt executable")
    args = parser.parse_args()
    verify(args.apk, args.aapt)
