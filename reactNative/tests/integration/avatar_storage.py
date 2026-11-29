"""Opt-in avatar HTTP acceptance against disposable DB and private dev R2.

Only synthetic fixture users/keys are mutated. External cleanup must finish
before the disposable database (which owns the cleanup journal) is removed.
"""
import base64
import json
import os
import re
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

API = os.environ['AGRI_ACCOUNT_API_URL']
DB = os.environ['AGRI_ACCOUNT_QA_DB']
if API != 'http://127.0.0.1:15066' or not re.fullmatch(r'agri-recovery-[0-9a-f]{8}-db', DB):
    raise RuntimeError('Only the disposable account fixture is permitted')
OUTPUT = Path(os.environ['AGRI_ACCOUNT_ARTIFACTS'])
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')


def request(path, method='GET', data=None, token=None, content_type='application/json'):
    headers = {'Content-Type': content_type}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    try:
        with urlopen(Request(API + path, data=data, headers=headers, method=method), timeout=25) as response:
            return response.status, response.read(), response.headers
    except HTTPError as error:
        return error.code, error.read(), error.headers


def register():
    status, raw, _ = request('/api/auth/register', 'POST', json.dumps({
        'fullName': 'Private avatar QA', 'email': 'avatar-' + uuid.uuid4().hex + '@example.test',
        'password': uuid.uuid4().hex,
    }).encode())
    assert status == 200, 'Synthetic QA registration failed'
    return json.loads(raw)


owner = register()
foreign = register()
owner_id = owner['user']['id']
assert re.fullmatch(r'[0-9a-f-]{36}', owner_id)
# Persist fixture ownership before any external upload, including interruption
# before its HTTP acknowledgement can be observed.
(OUTPUT / 'avatar-cleanup-owner.txt').write_text(owner_id, encoding='ascii')
boundary = 'agri-avatar-' + uuid.uuid4().hex
multipart = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="synthetic.png"\r\n'
             'Content-Type: image/png\r\n\r\n').encode() + PNG + f'\r\n--{boundary}--\r\n'.encode()
try:
    status, raw, _ = request('/api/users/avatar', 'POST', multipart, owner['token'], 'multipart/form-data; boundary=' + boundary)
    assert status == 200, 'Real R2 avatar upload failed with HTTP ' + str(status)
    profile = json.loads(raw)
    path = profile['avatarUrl']
    assert re.fullmatch('/api/users/avatar/users/' + owner_id + r'/avatars/[0-9a-f-]{36}\.png', path)
    status, image, headers = request(path, token=owner['token'])
    assert status == 200 and image == PNG, 'Owner private avatar bytes differ'
    assert headers.get_content_type() == 'image/png'
    assert headers.get('Cache-Control') == 'no-store' and headers.get('X-Content-Type-Options') == 'nosniff'
    assert request(path)[0] == 401, 'Anonymous request accessed private avatar'
    assert request(path, token=foreign['token'])[0] == 404, 'Foreign user accessed private avatar'
    status, raw, _ = request('/api/users/profile', token=owner['token'])
    assert status == 200 and json.loads(raw)['avatarUrl'] == path, 'Refresh did not persist avatar'
    (OUTPUT / 'avatar-result.json').write_text(json.dumps({'upload': 200, 'ownerRead': 200,
        'bytesMatch': True, 'guest': 401, 'foreign': 404, 'profileRefresh': True}, indent=2), encoding='utf-8')
    print('PASS real dev R2 avatar upload/read, private owner isolation and profile refresh')
finally:
    # Tell the parent which exact synthetic owner needs journal-backed cleanup.
    # This is written even when upload acknowledgement was lost.
    (OUTPUT / 'avatar-cleanup-owner.txt').write_text(owner_id, encoding='ascii')
