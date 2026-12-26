import base64
import hashlib
import hmac
import ipaddress
import os
import struct
import time
from .storage import read_json, write_json
from filelock import FileLock


def client_ip(request):
    peer = request.client.host if request.client else 'unknown'
    try:
        address = ipaddress.ip_address(peer)
        trusted = any(address in ipaddress.ip_network(value.strip()) for value in os.environ.get('CMS_TRUSTED_PROXY_IPS', '').split(',') if value.strip())
        if trusted:
            return str(ipaddress.ip_address(request.headers.get('x-real-ip', peer)))
    except ValueError:
        pass
    return peer


def audit(root, event, outcome, source='local'):
    # Fixed schema: never serialize request bodies, cookies, credentials or tokens.
    with FileLock(str(root / '.audit.lock'), timeout=15):
        records = read_json(root / 'audit.json', [])[-999:]
        records.append({'time': int(time.time()), 'event': event, 'outcome': outcome, 'source': source[:64]})
        write_json(root / 'audit.json', records)


def totp(secret, counter=None):
    counter = int(time.time() // 30) if counter is None else counter
    digest = hmac.new(base64.b32decode(secret), struct.pack('>Q', counter), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack('>I', digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)


def verify_totp(secret, code, last=-1):
    if len(code) != 6 or not code.isascii() or not code.isdigit(): return None
    current = int(time.time() // 30)
    for counter in (current - 1, current, current + 1):
        if counter > last and hmac.compare_digest(totp(secret, counter), code): return counter
    return None


def second_factor(admin, code):
    if not admin.get('totpSecret'): return True
    counter = verify_totp(admin['totpSecret'], code, admin.get('totpLast', -1))
    if counter is not None:
        admin['totpLast'] = counter
        return True
    hashed = hashlib.sha256(code.encode()).hexdigest()
    for value in admin.get('recoveryCodes', []):
        if hmac.compare_digest(value, hashed):
            admin['recoveryCodes'].remove(value)
            return True
    return False
