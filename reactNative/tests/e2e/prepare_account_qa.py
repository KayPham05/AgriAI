"""Create an ignored Expo experience with its own SecureStore scope for USB QA.

Copies current source/assets/config only; never copies .env, .expo or sessions.
Reuses installed dependencies through a local junction. No app source is edited.
"""
import json
import os
import shutil
import subprocess
import uuid
from pathlib import Path


def prepare():
    root = Path(__file__).resolve().parents[2]
    target = root / 'dist' / ('account-qa-app-' + uuid.uuid4().hex[:8])
    target.mkdir(parents=True)
    for folder in ('src', 'assets'):
        shutil.copytree(root / folder, target / folder)
    for name in ('package.json', 'tsconfig.json'):
        shutil.copyfile(root / name, target / name)
    config = json.loads((root / 'app.json').read_text(encoding='utf-8'))
    config['expo']['name'] = 'AgriVision Account QA'
    config['expo']['slug'] = target.name
    config['expo']['scheme'] = 'agrivision-account-qa'
    (target / 'app.json').write_text(json.dumps(config, indent=2), encoding='utf-8')
    # Paths are generated inside this workspace and passed as structured argv.
    junction = target / 'node_modules'
    powershell = "New-Item -ItemType Junction -Path $env:AGRI_QA_JUNCTION -Target $env:AGRI_QA_MODULES | Out-Null"
    subprocess.run(['powershell', '-NoProfile', '-Command', powershell], check=True, capture_output=True,
                   env=dict(os.environ, AGRI_QA_JUNCTION=str(junction), AGRI_QA_MODULES=str(root / 'node_modules')))
    metro = "const {getDefaultConfig}=require('expo/metro-config');\n"
    metro += "const config=getDefaultConfig(__dirname);\n"
    metro += 'config.watchFolders=[' + json.dumps(str(root)) + '];\n'
    metro += 'config.resolver.nodeModulesPaths=[' + json.dumps(str(root / 'node_modules')) + '];\n'
    metro += 'module.exports=config;\n'
    (target / 'metro.config.js').write_text(metro, encoding='utf-8')
    return target


if __name__ == '__main__':
    print(prepare())
