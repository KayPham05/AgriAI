import os
import json
import secrets
import socket
import sys
import subprocess
import time
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[2]
prefix = 'agri-recovery-' + secrets.token_hex(4)
qa = root / 'dist/recovery-qa' / prefix
qa.mkdir(parents=True, exist_ok=True)
(qa / 'inbox').mkdir(exist_ok=True)
(qa / 'staging').mkdir(exist_ok=True)
containers = []
image = os.environ.get('AGRI_RECOVERY_IMAGE', 'agriai-backend:agri163-lockout')
test_path = {
    'recovery': 'tests/integration/passwordRecoveryApi.test.mjs',
    'account': 'tests/integration/accountApi.test.mjs',
    'settings': 'tests/integration/accountSettingsApi.test.mjs',
    'native-settings': 'tests/e2e/account_settings_smoke.py',
    'avatar-storage': 'tests/integration/avatar_storage.py',
    'deletion-storage': 'tests/integration/deletion_storage.py',
    'native-deletion': 'tests/e2e/account_settings_smoke.py',
}.get(sys.argv[1] if len(sys.argv) == 2 else 'recovery')
if not test_path or len(sys.argv) > 2:
    raise ValueError('Choose recovery, account, settings, native-settings, avatar-storage or deletion-storage')

docker_environment = os.environ.copy()
real_storage = test_path.endswith(('avatar_storage.py', 'deletion_storage.py'))
if real_storage:
    if os.environ.get('AGRI_REAL_AVATAR_STORAGE') != '1':
        raise RuntimeError('Real private dev storage requires explicit AGRI_REAL_AVATAR_STORAGE=1')
    inspected = subprocess.run(['docker', 'inspect', 'agriai-backend-1'], check=True, capture_output=True, text=True)
    configured = dict(value.split('=', 1) for value in json.loads(inspected.stdout)[0]['Config']['Env'] if '=' in value)
    if configured.get('R2__BucketName') != 'agrivision-images-dev':
        raise RuntimeError('Avatar acceptance is restricted to the private development bucket')
    for name in ('ServiceUrl', 'BucketName', 'AccessKeyId', 'SecretAccessKey'):
        key = 'R2__' + name
        if not configured.get(key):
            raise RuntimeError('Required private dev storage setting is absent: ' + key)
        docker_environment[key] = configured[key]

def run(*args, **kwargs):
    kwargs.setdefault('env', docker_environment)
    return subprocess.run(list(args), check=True, capture_output=True, text=True, **kwargs)

def container(suffix, *args):
    name = prefix + '-' + suffix
    containers.append(name)
    return run('docker', 'run', '--name', name, '--network', prefix, *args)

try:
    # Refuse an occupied port rather than accidentally testing another API.
    with socket.socket() as port_check:
        port_check.bind(('127.0.0.1', 15066))
    run(os.environ.get('AGRI_OPENSSL', 'C:/Program Files/Git/usr/bin/openssl.exe'), 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
        '-keyout', str(qa / 'key.pem'), '-out', str(qa / 'cert.pem'), '-days', '1',
        '-subj', '/CN=agri-recovery-smtp', '-addext', 'subjectAltName=DNS:agri-recovery-smtp')
    run('docker', 'network', 'create', prefix)
    password = secrets.token_hex(16)
    container('db', '-d', '--network-alias', 'recovery-db', '--tmpfs', '/var/lib/postgresql/data',
              '-e', 'POSTGRES_DB=recovery_qa', '-e', 'POSTGRES_USER=qa',
              '-e', 'POSTGRES_PASSWORD=' + password, 'postgres:16-alpine')
    for attempt in range(20):
        ready = subprocess.run(['docker', 'exec', prefix + '-db', 'pg_isready', '-U', 'qa'], capture_output=True)
        if ready.returncode == 0:
            break
        time.sleep(1)
    else:
        raise RuntimeError('Disposable PostgreSQL did not start')
    smtp = prefix + '-smtp'
    containers.append(smtp)
    run('docker', 'create', '--name', smtp, '--network', prefix, '--network-alias', 'agri-recovery-smtp',
        'python:3.12-alpine', 'python', '/smtp.py')
    run('docker', 'cp', str(qa), smtp + ':/qa')
    run('docker', 'cp', str(root / 'tests/integration/fixtures/login_otp_smtp.py'), smtp + ':/smtp.py')
    run('docker', 'start', smtp)
    env = {
        'ASPNETCORE_ENVIRONMENT': 'Production',
        'ConnectionStrings__DefaultConnection': 'Host=recovery-db;Database=recovery_qa;Username=qa;Password=' + password,
        'JwtSettings__Secret': secrets.token_hex(32),
        'Smtp__Host': 'agri-recovery-smtp', 'Smtp__Port': '2525',
        'Smtp__Sender': 'qa@example.test', 'Smtp__Password': 'synthetic-only',
        'SSL_CERT_FILE': '/qa/cert.pem',
        'R2__ServiceUrl': 'https://qa.r2.cloudflarestorage.com',
        'R2__BucketName': 'qa', 'R2__AccessKeyId': 'synthetic-only', 'R2__SecretAccessKey': 'synthetic-only',
        'AccountDeletion__Enabled': 'true' if test_path.endswith('deletion_storage.py') or sys.argv[1:] == ['native-deletion'] else 'false',
    }
    settings = []
    for key, value in env.items():
        # Real credentials are inherited by name, never placed in command args.
        settings += ['-e', key if real_storage and key.startswith('R2__') else key + '=' + value]
    container('migrate', *settings, image, '--migrate')
    api = prefix + '-api'
    containers.append(api)
    run('docker', 'create', '--name', api, '--network', prefix, '-p', '127.0.0.1:15066:8080', *settings, image)
    run('docker', 'cp', str(qa), api + ':/qa')
    run('docker', 'start', api)
    published = run('docker', 'port', api, '8080').stdout.strip()
    if published != '127.0.0.1:15066':
        raise RuntimeError('QA API must own the expected loopback-only port')
    for attempt in range(20):
        try:
            with urllib.request.urlopen('http://127.0.0.1:15066/api/health', timeout=2) as response:
                if response.status == 200:
                    break
        except Exception:
            time.sleep(1)
    else:
        raise RuntimeError('Disposable API did not start')
    # Copy captured messages while the Node test waits for SMTP delivery.
    import threading
    stopped = threading.Event()
    capture_errors = []
    def sync_inbox():
        while not stopped.wait(0.1):
            try:
                # Docker writes only to staging. Publish each complete message
                # once so readers never race with an overwrite on Windows.
                run('docker', 'cp', smtp + ':/qa/inbox/.', str(qa / 'staging'))
                for message in (qa / 'staging').glob('*.json'):
                    destination = qa / 'inbox' / message.name
                    if not destination.exists():
                        os.replace(message, destination)
            except Exception as error:
                capture_errors.append(error)
                stopped.set()
                return
    worker = threading.Thread(target=sync_inbox, daemon=True)
    worker.start()
    test_env = dict(os.environ, AGRI_RECOVERY_API_URL='http://127.0.0.1:15066', AGRI_RECOVERY_INBOX=str(qa / 'inbox'),
                    AGRI_ACCOUNT_API_URL='http://127.0.0.1:15066', AGRI_ACCOUNT_QA_DB=prefix + '-db',
                    AGRI_ACCOUNT_ARTIFACTS=str(qa))
    if test_path.endswith('.py'):
        result = run(sys.executable, '-X', 'utf8', test_path, cwd=root, env=test_env)
    else:
        result = run('powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(root / 'pnpm.ps1'),
                     'exec', 'node', '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--test',
                     test_path, cwd=root, env=test_env)
    (qa / 'result.log').write_text(result.stdout + result.stderr, encoding='utf-8')
    if capture_errors:
        raise RuntimeError('SMTP inbox capture failed') from capture_errors[0]
    print(result.stdout, flush=True)
except subprocess.CalledProcessError as error:
    if 'api' in globals():
        import re
        logs = subprocess.run(['docker', 'logs', api], capture_output=True, text=True)
        # Record route/status only. Never retain request bodies, SMTP codes,
        # authorization headers or container environment configuration.
        requests = [line for line in (logs.stdout + logs.stderr).splitlines()
                    if re.search(r'Request (starting|finished).* /?https?://[^ ]+/api/', line)]
        (qa / 'http-routes.log').write_text('\n'.join(requests), encoding='utf-8')
    print(error.stdout, error.stderr, flush=True)
    raise
finally:
    if 'stopped' in globals():
        stopped.set()
        worker.join(timeout=5)
    if real_storage and (qa / 'avatar-cleanup-owner.txt').exists():
        import re
        owner = (qa / 'avatar-cleanup-owner.txt').read_text(encoding='ascii')
        if not re.fullmatch(r'[0-9a-f-]{36}', owner):
            raise RuntimeError('Invalid cleanup owner; preserve disposable fixture for review')
        try:
            run('docker', 'stop', '--time', '30', api)
            # Queue only this run's synthetic avatar, including a lost upload
            # acknowledgement. The journal already owns any unacknowledged key.
            sql = f"""BEGIN;
INSERT INTO pending_image_uploads(object_key,user_id,created_at)
SELECT substring(avatar_url from 19), id, now()-interval '2 hours' FROM users
WHERE id='{owner}' AND avatar_url LIKE '/api/users/avatar/users/{owner}/avatars/%'
ON CONFLICT (object_key) DO UPDATE SET created_at=now()-interval '2 hours';
UPDATE users SET avatar_url=NULL WHERE id='{owner}';
UPDATE pending_image_uploads SET created_at=now()-interval '2 hours'
WHERE user_id='{owner}' AND object_key LIKE 'users/{owner}/avatars/%';
COMMIT;"""
            run('docker', 'exec', prefix + '-db', 'psql', '-U', 'qa', '-d', 'recovery_qa', '-v', 'ON_ERROR_STOP=1', '-c', sql)
            container('cleanup', *settings, image, '--expire-images')
            remaining = run('docker', 'exec', prefix + '-db', 'psql', '-U', 'qa', '-d', 'recovery_qa', '-tAc',
                            f"SELECT count(*) FROM pending_image_uploads WHERE user_id='{owner}'").stdout.strip()
            if remaining != '0':
                raise RuntimeError('Owned avatar cleanup journal is not empty')
            (qa / 'avatar-cleanup.json').write_text('{"confirmed":true,"remainingOwnedIntents":0}', encoding='utf-8')
            print('PASS owned real-storage objects cleaned through the disposable DB journal', flush=True)
        except Exception:
            # Keep durable intents and the isolated DB if cloud cleanup failed.
            # Never silently drop the only record of a created external object.
            raise RuntimeError('Real avatar cleanup unconfirmed; isolated fixture retained: ' + prefix) from None
    for name in reversed(containers):
        subprocess.run(['docker', 'rm', '-f', name], capture_output=True)
    subprocess.run(['docker', 'network', 'rm', prefix], capture_output=True)
    for name in ('key.pem', 'cert.pem'):
        (qa / name).unlink(missing_ok=True)
