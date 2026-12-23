import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZipFile

from verify_staging_apk import verify


class StagingApkTest(unittest.TestCase):
    def test_requires_configured_web_client_in_bundle(self):
        with TemporaryDirectory() as directory:
            apk = Path(directory) / "fixture.apk"
            with ZipFile(apk, "w") as archive:
                archive.writestr("assets/index.android.bundle",
                                 b"https://staging.tomari.id.vn 123-other.apps.googleusercontent.com")
            for client in (" ", "123-web.apps.googleusercontent.com"):
                with self.subTest(client=client), patch.dict(
                    os.environ, {"EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID": client}
                ), patch("subprocess.check_output", return_value=""):
                    with self.assertRaisesRegex(SystemExit, "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID"):
                        verify(apk, "aapt")
