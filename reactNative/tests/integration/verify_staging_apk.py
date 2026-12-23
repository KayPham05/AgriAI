"""Verify the Android manifest and embedded API origin before handing out a staging APK."""

import argparse
import json
import os
import re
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

    client_id = os.getenv("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID", "").strip()
    if not re.fullmatch(r"[\w-]+\.apps\.googleusercontent\.com", client_id, re.ASCII):
        raise SystemExit("Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID to the staging Web client ID")
    if client_id.encode() not in bundle:
        raise SystemExit("Expected EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID not found in the bundle")

    manifest = subprocess.check_output(
        [aapt, "dump", "badging", str(apk)], encoding="utf-8", errors="replace"
    )
    expected = [
        "package: name='com.agrivision.mobile.dev'",
        f"versionName='{expo['version']}'",
        f"versionCode='{expo['android']['versionCode']}'",
        "application-label:'AgriVision Staging'",
    ]
    for value in expected:
        if value not in manifest:
            raise SystemExit(f"Missing Android metadata: {value}")
    print(f"Staging origin, Google Web client ID and Android metadata verified for {apk.name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--aapt", default="aapt", help="Android SDK build-tools aapt executable")
    args = parser.parse_args()
    verify(args.apk, args.aapt)
