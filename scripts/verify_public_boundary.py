"""Read-only / denied-call checks using only the app's public client key. No credentials."""
import json
import re
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

source = (Path(__file__).resolve().parents[1] / 'App/Cloud/CloudConfiguration.swift').read_text(encoding='utf-8')
base = re.search(r'projectURL = URL\(string: "([^"]+)"', source).group(1)
key = re.search(r'publishableKey = "([^"]+)"', source).group(1)

def call(path, body=None):
    headers = {'apikey': key, 'Content-Type': 'application/json'}
    request = Request(base + path, headers=headers, data=None if body is None else json.dumps(body).encode())
    try:
        with urlopen(request, timeout=30) as response:
            return response.status, json.load(response)
    except HTTPError as error:
        return error.code, json.loads(error.read())

status, settings = call('/auth/v1/settings')
assert status == 200, f'Auth settings failed: HTTP {status}'
assert settings.get('external', {}).get('email') is True, 'Email authentication must be enabled'
assert settings.get('mailer_autoconfirm') is False, 'Email confirmation must remain enabled'
print('PASS: email auth enabled; confirmation required')

status, result = call('/rest/v1/finance_snapshots?select=user_id&limit=1')
assert status in (401, 403) and result.get('code') == '42501', f'Anonymous table read not denied: HTTP {status}'
print('PASS: anonymous REST read denied')

status, result = call('/rest/v1/rpc/put_finance_snapshot', {
    'p_user_id': 'f1000000-0000-0000-0000-000000000001',
    'p_payload': {}, 'p_expected_revision': 0,
    'p_request_id': 'f2000000-0000-0000-0000-000000000001'
})
assert status in (401, 403) and result.get('code') == '42501', f'Anonymous RPC not denied: HTTP {status}'
print('PASS: anonymous REST write denied')
