"""Build an optional read-only UI snapshot instrumentation APK with local SDK.

No dependency downloads, device installation or production source changes.
Each generated package is unique; the caller owns install/uninstall on QA device.
"""
import json
import os
import shutil
import subprocess
import uuid
import zipfile
from pathlib import Path


def build():
    root = Path(__file__).resolve().parents[2]
    output = root / 'dist' / ('android-tree-' + uuid.uuid4().hex[:8])
    output.mkdir(parents=True)
    sdk = Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk'
    tools = sdk / 'build-tools/36.0.0'
    android = sdk / 'platforms/android-35/android.jar'
    javac = shutil.which('javac')
    if not javac or not android.exists():
        raise RuntimeError('Existing JDK and Android SDK 35/build-tools 36 are required')
    properties = subprocess.run(['java', '-XshowSettings:properties', '-version'], capture_output=True, text=True, check=True)
    java_home = next(line.split('=', 1)[1].strip() for line in properties.stderr.splitlines() if 'java.home =' in line)
    environment = dict(os.environ, JAVA_HOME=java_home)
    def run(*args):
        subprocess.run([str(arg) for arg in args], check=True, capture_output=True, env=environment)
    package = 'com.agrivision.qatree.t' + uuid.uuid4().hex[:8]
    manifest = output / 'AndroidManifest.xml'
    manifest.write_text(f'''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="{package}">
<uses-sdk android:minSdkVersion="23" android:targetSdkVersion="33"/>
<application android:debuggable="true" android:testOnly="true" android:label="AgriVision QA Tree"/>
<instrumentation android:name="com.agrivision.qatree.TreeInstrumentation" android:targetPackage="{package}"/>
</manifest>''', encoding='utf-8')
    classes = output / 'classes'
    dex = output / 'dex'
    classes.mkdir()
    dex.mkdir()
    run(javac, '--release', '17', '-classpath', android, '-d', classes, Path(__file__).parent / 'android_tree/TreeInstrumentation.java')
    run(tools / 'd8.bat', '--lib', android, '--output', dex, classes / 'com/agrivision/qatree/TreeInstrumentation.class')
    run(tools / 'aapt2.exe', 'link', '-I', android, '--manifest', manifest, '-o', output / 'base.apk')
    with zipfile.ZipFile(output / 'base.apk', 'a') as apk:
        apk.write(dex / 'classes.dex', 'classes.dex')
    run(tools / 'zipalign.exe', '-f', '4', output / 'base.apk', output / 'aligned.apk')
    keystore = output / 'qa.jks'
    password = uuid.uuid4().hex
    run(Path(java_home) / 'bin/keytool.exe', '-genkeypair', '-alias', 'qa', '-keyalg', 'RSA',
        '-keystore', keystore, '-storepass', password, '-keypass', password, '-validity', '1', '-dname', 'CN=AgriVision QA')
    run(tools / 'apksigner.bat', 'sign', '--ks', keystore, '--ks-key-alias', 'qa', '--ks-pass', 'pass:' + password,
        '--out', output / 'tree.apk', output / 'aligned.apk')
    keystore.unlink()
    (output / 'package.json').write_text(json.dumps({'package': package}), encoding='utf-8')
    return output


if __name__ == '__main__':
    print(build())
