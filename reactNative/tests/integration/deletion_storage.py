"""Real dev-storage deletion of one owned synthetic account, never project DB users."""
import json
import os
import re
import subprocess
import time
from pathlib import Path
from urllib.request import Request, urlopen

# Reuse the guarded avatar fixture: uploads only a generated 1px PNG, verifies
# Bearer isolation, and records this exact owner for interruption-safe cleanup.
import avatar_storage as fixture

owner = fixture.owner
token = owner['token']
status, raw, _ = fixture.request('/api/users/account-deletion', token=token)
assert status == 200 and json.loads(raw)['available'] is True
status, raw, _ = fixture.request('/api/users/account-deletion/code', 'POST', token=token)
assert status == 200, 'Deletion code was not issued'
issued = json.loads(raw)
assert issued['retentionPolicy'] == 'anonymized-history'
code = None
for attempt in range(30):
    for path in Path(os.environ['AGRI_RECOVERY_INBOX']).glob('*.json'):
        message = json.loads(path.read_text(encoding='utf-8'))
        if message['to'] == owner['user']['email'] and message['subject'] == 'Mã xóa tài khoản AgriAI':
            match = re.search(r'>([0-9]{8})</div>', message['body'])
            if match:
                code = match.group(1)
                break
    if code:
        break
    time.sleep(.2)
assert code, 'Purpose-specific OTP was not delivered by captured SMTP'
status, _, _ = fixture.request('/api/users/account-deletion', 'POST', json.dumps({
    'requestId': issued['requestId'], 'challengeId': issued['challengeId'],
    'code': code, 'acknowledgedImpact': True,
}).encode(), token)
assert status == 204, 'Deletion was not confirmed by real storage/API'
assert fixture.request('/api/users/profile', token=token)[0] == 401
assert fixture.request('/api/users/profile', token=fixture.foreign['token'])[0] == 200
with urlopen(Request(fixture.API + '/api/users/account-deletion/' + issued['requestId'],
                    headers={'X-Deletion-Receipt': issued['statusToken']}), timeout=15) as response:
    body = json.load(response)
    assert response.status == 200 and body == {'state': 'completed', 'retentionPolicy': 'anonymized-history'}
sql = f"SELECT count(*) FROM users WHERE id='{fixture.owner_id}'"
remaining = subprocess.run(['docker', 'exec', fixture.DB, 'psql', '-U', 'qa', '-d', 'recovery_qa', '-tAc', sql],
                           check=True, capture_output=True, text=True).stdout.strip()
assert remaining == '0', 'Synthetic owner still exists'
(fixture.OUTPUT / 'deletion-result.json').write_text(json.dumps({'confirm': 204, 'revokedSession': 401,
    'foreignAccountIntact': 200, 'receipt': 'completed', 'ownerRows': 0, 'storage': 'real-dev-R2'}, indent=2), encoding='utf-8')
print('PASS real ASP.NET/PostgreSQL/SMTP/dev-R2 deletion, revocation, foreign isolation and anonymous receipt')
