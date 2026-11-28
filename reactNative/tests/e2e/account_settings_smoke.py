"""Explicit USB acceptance with synthetic data in the disposable account fixture.

Requires an otherwise idle, already-authorized phone and the separate experience
created by prepare_account_qa.py on Metro 8095, using loopback QA API 15066.
Verifies a distinct SecureStore scope before opening; does not touch project DB.
"""
import base64
import json
import os
import re
import subprocess
import time
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
SERIAL = os.environ.get('AGRI_NATIVE_SERIAL', '')
if SERIAL != '11046644BW001504':
    raise RuntimeError('Explicit AGRI_NATIVE_SERIAL must identify the authorized QA phone')
DB = os.environ.get('AGRI_ACCOUNT_QA_DB', '')
if not re.fullmatch(r'agri-recovery-[0-9a-f]{8}-db', DB):
    raise RuntimeError('Only the disposable fixture database is permitted')
API = os.environ.get('AGRI_ACCOUNT_API_URL')
if API != 'http://127.0.0.1:15066':
    raise RuntimeError('Use only the isolated account API')
INBOX = Path(os.environ['AGRI_RECOVERY_INBOX'])
OUTPUT = ROOT / 'dist' / ('account-native-' + uuid.uuid4().hex[:8])
OUTPUT.mkdir(parents=True)
ADB = str(Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk/platform-tools/adb.exe')
REMOTE = '/sdcard/agri177-native-' + uuid.uuid4().hex + '.xml'
TREE_PACKAGE = os.environ.get('AGRI_NATIVE_TREE_PACKAGE', '')
if TREE_PACKAGE and not re.fullmatch(r'com\.agrivision\.qatree\.t[0-9a-f]{8}', TREE_PACKAGE):
    raise RuntimeError('Only the generated read-only QA instrumentation package is permitted')
evidence = []


def command(*args):
    return subprocess.run([ADB, '-s', SERIAL, *args], check=True, capture_output=True, timeout=25).stdout


def tree(*, allow_picker=False, transition=False):
    # Some vendor builds exit zero even when Accessibility cannot dump. Never
    # read the previous screen's XML after that failure.
    if TREE_PACKAGE:
        result = command('shell', 'am', 'instrument', '-w', TREE_PACKAGE + '/com.agrivision.qatree.TreeInstrumentation')
        encoded = re.search(rb'INSTRUMENTATION_RESULT: tree_base64=([A-Za-z0-9+/=]+)', result)
        if not encoded:
            raise RuntimeError('Read-only QA instrumentation could not capture the active window')
        xml = base64.b64decode(encoded[1], validate=True)
    else:
        for attempt in range(3):
            command('shell', 'rm', '-f', REMOTE)
            result = subprocess.run([ADB, '-s', SERIAL, 'shell', 'uiautomator', 'dump', '--compressed', REMOTE],
                                    capture_output=True, timeout=25)
            if result.returncode == 0 and b'dumped to:' in result.stdout:
                break
            (OUTPUT / 'hierarchy-errors.log').open('ab').write(result.stdout + result.stderr + b'\n')
        else:
            raise RuntimeError('Android did not publish a fresh UI hierarchy; see hierarchy-errors.log')
        xml = command('shell', 'cat', REMOTE)
    nodes = [node.attrib for node in ET.fromstring(xml).iter('node')]
    picker = allow_picker and any('photopicker' in node.get('resource-id', '').lower()
                                 or 'providers.media' in node.get('package', '')
                                 or node.get('package') in ('com.google.android.apps.photos', 'com.google.android.photopicker') for node in nodes)
    if not transition and not picker and not any(node.get('package') == 'host.exp.exponent' for node in nodes):
        raise RuntimeError('Unexpected foreground packages: ' + ', '.join(sorted({node.get('package', '') for node in nodes})))
    return nodes


def bounds(node):
    return list(map(int, re.findall(r'\d+', node['bounds'])))


def find(label, *, editable=False, button=False, scroll=False, last=False):
    for attempt in range(8 if scroll else 1):
        nodes = tree()
        matches = [node for node in nodes if node.get('content-desc') == label]
        # Text can have a richer accessibility label (e.g. "Email: …").
        matches += [node for node in nodes if node.get('text') == label and node not in matches]
        for node in reversed(matches) if last else matches:
            left, top, right, bottom = bounds(node)
            if right <= left or bottom <= top:
                continue
            if editable and node.get('class') != 'android.widget.EditText':
                continue
            if button and node.get('clickable') != 'true':
                continue
            return node
        if scroll:
            command('shell', 'input', 'swipe', '360', '1180', '360', '480', '250')
    return None


def wait(label, **kwargs):
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline:
        node = find(label, **kwargs)
        if node:
            return node
        time.sleep(0.25)
    raise AssertionError('Expected native control/state: ' + label)


def tap(label, *, last=False):
    node = wait(label, button=True, scroll=True, last=last)
    if node.get('enabled') != 'true':
        raise AssertionError('Control is disabled: ' + label)
    left, top, right, bottom = bounds(node)
    command('shell', 'input', 'tap', str((left + right) // 2), str((top + bottom) // 2))


def dismiss_keyboard():
    state = command('shell', 'dumpsys', 'input_method').decode('utf-8', errors='replace')
    if re.search(r'(?:mInputShown|isInputViewShown|mIsInputViewShown)=true', state):
        command('shell', 'input', 'keyevent', '4')


def enter(label, value):
    # All fixture values are deliberately ASCII; no shell metacharacters.
    if not re.fullmatch(r'[A-Za-z0-9@._ +\-]+', value):
        raise ValueError('Unsupported fixture text')
    node = wait(label, editable=True, scroll=True)
    left, top, right, bottom = bounds(node)
    command('shell', 'input', 'tap', str((left + right) // 2), str((top + bottom) // 2))
    command('shell', 'input', 'keycombination', '113', '29')
    command('shell', 'input', 'keyevent', '67')
    command('shell', 'input', 'text', value.replace(' ', '%s'))
    dismiss_keyboard()
    actual = wait(label, editable=True, scroll=True)
    if label in ['Email', 'Họ và tên', 'Mã xác nhận', 'Mã xác minh 8 số']:
        assert actual.get('text') == value, 'The installed IME changed the fixture value: ' + label


def http(path, method='GET', body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urlopen(Request(API + path, data=data, headers=headers, method=method), timeout=12) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except HTTPError as error:
        return error.code, None


def mail_code(subject):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        messages = [json.loads(path.read_text(encoding='utf-8')) for path in INBOX.glob('*.json')]
        for message in messages:
            if message['to'] == email and message['subject'] == subject:
                found = re.search(r'>([0-9]{8})</div>', message['body'])
                if found:
                    return found[1]
        time.sleep(0.2)
    raise AssertionError('Purpose-specific email missing from the isolated SMTP inbox')


def capture(name):
    (OUTPUT / (name + '.png')).write_bytes(command('exec-out', 'screencap', '-p'))


def passed(name):
    evidence.append(name)
    (OUTPUT / 'result.json').write_text(json.dumps({'passed': evidence}, indent=2), encoding='utf-8')
    print('PASS ' + name, flush=True)


def wait_for_expo_window():
    # am start completes before the accessibility window has necessarily moved
    # from the prior picker/launcher to Expo. Observe only; never tap that app.
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if any(node.get('package') == 'host.exp.exponent' for node in tree(transition=True)):
            return
        time.sleep(0.2)
    raise AssertionError('Expo accessibility window did not become active')


def login(password):
    # Startup intentionally resolves Guest through Welcome before public Login.
    if not find('Chào mừng bạn trở lại'):
        tap('Đăng nhập', last=True)
    wait('Chào mừng bạn trở lại')
    enter('Email', email)
    enter('Mật khẩu', password)
    for attempt in range(10):
        captcha = next(node['content-desc'].removeprefix('Mã CAPTCHA: ') for node in tree()
                       if node.get('content-desc', '').startswith('Mã CAPTCHA: '))
        if not re.search(r'[AEIOUY]', captcha):
            break
        tap('Tạo mã CAPTCHA mới')
    else:
        raise AssertionError('No IME-neutral CAPTCHA obtained through the normal reload control')
    enter('Mã xác nhận', captcha)
    tap('Đăng nhập', last=True)
    wait('Trang chủ')


def verify_isolated_experience():
    manifests = []
    for port in (8094, 8095):
        request = Request(f'http://127.0.0.1:{port}/', headers={
            'expo-platform': 'android', 'Accept': 'application/expo+json',
        })
        with urlopen(request, timeout=15) as response:
            manifests.append(json.loads(response.read()))
    main, qa = [manifest['extra'] for manifest in manifests]
    assert main['scopeKey'] and qa['scopeKey'] and main['scopeKey'] != qa['scopeKey'], 'QA must not share real SecureStore'
    assert re.fullmatch(r'account-qa-app-[0-9a-f]{8}', qa['expoClient']['slug']), 'Use prepare_account_qa.py'
    project = Path(qa['expoClient']['_internal']['projectRoot']).resolve()
    assert project.parent == (ROOT / 'dist').resolve() and project.name == qa['expoClient']['slug']
    (OUTPUT / 'scope-isolation.json').write_text('{"distinctSecureStoreScope":true}', encoding='utf-8')


def cancel_avatar_picker():
    before = http('/api/users/profile', token=registration['token'])[1]['avatarUrl']
    tap('Đổi ảnh')
    nodes = tree(allow_picker=True)
    assert any('photopicker' in node.get('resource-id', '').lower()
               or 'providers.media' in node.get('package', '')
               or node.get('package') in ('com.google.android.apps.photos', 'com.google.android.photopicker') for node in nodes), 'Expected Android photo picker'
    # Do not inspect, capture or select any personal media on the phone.
    command('shell', 'input', 'keyevent', '4')
    wait('Họ và tên', editable=True, scroll=True)
    assert http('/api/users/profile', token=registration['token'])[1]['avatarUrl'] == before
    passed('S21 native photo picker opens; cancel keeps the stored avatar unchanged')


def delete_account_native():
    tap('Bảo mật')
    wait('Đang tắt')
    tap('Xóa tài khoản')
    consent = wait('Tôi đã hiểu tác động và đồng ý xóa tài khoản', scroll=True)
    left, top, right, bottom = bounds(consent)
    command('shell', 'input', 'tap', str((left + right) // 2), str((top + bottom) // 2))
    tap('Gửi mã xóa tài khoản')
    enter('Mã xóa tài khoản 8 số', mail_code('Mã xóa tài khoản AgriAI'))
    capture('deletion-confirm')
    tap('Xác nhận xóa vĩnh viễn')
    wait('Tài khoản đã được xóa. Lịch sử chẩn đoán được giữ dưới dạng ẩn danh.')
    assert http('/api/users/profile', token=registration['token'])[0] == 401
    command('shell', 'input', 'keyevent', '4')
    assert not any(node.get('text') in [email, 'Chào QA 67890', 'Chào Android Account QA'] for node in tree())
    capture('deletion-completed-back')
    passed('S25 real deletion OTP clears native session and Back cannot restore private data')


original_font = command('shell', 'settings', 'get', 'system', 'font_scale').decode().strip()
registration = None
email = str(uuid.uuid4().int) + '@b.invalid'
password = '9' + str(uuid.uuid4().int)[:16]
new_password = '8' + str(uuid.uuid4().int)[:16]
try:
    # The main app may be signed in. Never write that experience's SecureStore.
    verify_isolated_experience()
    status, registration = http('/api/auth/register', 'POST', {'email': email, 'password': password, 'fullName': 'Android Account QA'})
    assert status == 200
    command('reverse', 'tcp:8095', 'tcp:8095')
    command('reverse', 'tcp:15066', 'tcp:15066')
    # Expo Go may retain the previous port's loaded JS experience. Match the
    # existing native auth harness: start the QA experience in a fresh process.
    command('shell', 'am', 'force-stop', 'host.exp.exponent')
    command('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', 'exp://127.0.0.1:8095/--/login', '-f', '0x14000000', 'host.exp.exponent')
    wait_for_expo_window()
    login(password)
    passed('Native login uses the actual QA API and reaches Home')
    tap('Tài khoản')
    wait(email)
    capture('account-user')
    if os.environ.get('AGRI_NATIVE_DELETION_ONLY') == '1':
        delete_account_native()
        raise SystemExit(0)
    tap('Thông tin cá nhân')
    wait('Họ và tên', editable=True)
    assert not find('Email', editable=True), 'Email must not be editable'
    enter('Họ và tên', 'Q' * 61)
    tap('Lưu tên')
    wait('Họ và tên cần từ 1 đến 60 ký tự.')
    assert http('/api/users/profile', token=registration['token'])[1]['fullName'] == 'Android Account QA'
    passed('S21 61-character name is rejected on native UI without changing the stored name')
    enter('Họ và tên', 'QA 67890')
    tap('Lưu tên')
    wait('Đã lưu tên.')
    actual = http('/api/users/profile', token=registration['token'])[1]
    assert actual['fullName'] == 'QA 67890' and actual['email'] == email
    capture('account-edit-saved')
    passed('S21 name persisted, email stayed read-only and separate from avatar')
    if os.environ.get('AGRI_NATIVE_CHECK_PICKER') == '1':
        cancel_avatar_picker()
    tap('Quay lại')
    wait('QA 67890')
    tap('Bảo mật')
    wait('Đang tắt')
    tap('Bật 2FA')
    tap('Gửi mã xác minh')
    enter('Mã xác minh 8 số', mail_code('Mã bật xác thực hai lớp AgriAI'))
    tap('Xác nhận bật 2FA')
    wait('Đã xác nhận bật 2FA.')
    tap('Quay lại')
    wait('Đang bật')
    assert http('/api/auth/two-factor', token=registration['token'])[1] == {'enabled': True}
    capture('security-enabled')
    passed('S22/S24 enable OTP and return navigation show server-owned enabled state')
    tap('Tắt 2FA')
    tap('Hủy')
    wait('Đang bật')
    assert http('/api/auth/two-factor', token=registration['token'])[1] == {'enabled': True}
    passed('S22 cancel disable keeps server and native UI enabled')
    tap('Tắt 2FA')
    tap('Gửi mã xác minh')
    enter('Mã xác minh 8 số', mail_code('Mã tắt xác thực hai lớp AgriAI'))
    tap('Xác nhận tắt 2FA')
    wait('Đã xác nhận tắt 2FA.')
    tap('Quay lại')
    wait('Đang tắt')
    assert http('/api/auth/two-factor', token=registration['token'])[1] == {'enabled': False}
    passed('S24 disable OTP persists and returning Security re-reads disabled')
    tap('Đổi mật khẩu')
    enter('Mật khẩu hiện tại', password)
    enter('Mật khẩu mới', new_password)
    enter('Nhập lại mật khẩu mới', new_password)
    tap('Gửi mã xác minh')
    enter('Mã xác minh 8 số', mail_code('Mã đổi mật khẩu AgriAI'))
    tap('Đổi mật khẩu')
    wait('Mật khẩu đã đổi. Vui lòng đăng nhập lại.')
    assert http('/api/users/profile', token=registration['token'])[0] == 401
    passed('S23 password-change OTP revokes the old session and opens native Login')
    login(new_password)
    wait('Chào QA 67890')
    passed('S23 new password logs in and restores the persisted display name')
    tap('Tài khoản')
    wait(email)
    tap('Đăng xuất')
    wait('Bạn đang dùng với tư cách khách')
    command('shell', 'input', 'keyevent', '4')
    assert not any(node.get('text') in [email, 'Chào QA 67890'] for node in tree())
    capture('logout-back')
    passed('S20 native logout and Android Back cannot restore private data')
    if os.environ.get('AGRI_NATIVE_CHECK_DELETION') == '1':
        command('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'exp://127.0.0.1:8095/--/account', 'host.exp.exponent')
        tap('Đăng nhập')
        login(new_password)
        # Account's approved return target brings login back to Account.
        wait(email)
        delete_account_native()
except Exception:
    capture('failure')
    try:
        (OUTPUT / 'failure-tree.json').write_text(json.dumps(tree(), ensure_ascii=False), encoding='utf-8')
    except Exception as diagnostic:
        (OUTPUT / 'failure-diagnostic.txt').write_text(type(diagnostic).__name__, encoding='utf-8')
    raise
finally:
    command('shell', 'settings', 'put', 'system', 'font_scale', original_font)
    if registration:
        http('/api/auth/logout', 'POST', token=registration['token'])
    command('shell', 'rm', '-f', REMOTE)
    command('shell', 'am', 'force-stop', 'host.exp.exponent')
    command('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'exp://127.0.0.1:8094/--/account', 'host.exp.exponent')
    print('Native artifacts: ' + str(OUTPUT.relative_to(ROOT)), flush=True)
