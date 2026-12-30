import os
import hashlib
import hmac
import time
import re
import base64
import json
from urllib.request import Request, urlopen

AUTH_SECRET = os.getenv("AUTH_SECRET", "").strip()


def _generate_token(phone, epoch):
    if not epoch or len(AUTH_SECRET) < 32:
        raise ValueError("Session service unavailable")
    expiry = int(time.time()) + (86400 * 30)  # 30 days
    data = f"{phone}:{expiry}:{epoch}"
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), data.encode("utf-8"), hashlib.sha256).hexdigest()
    token = base64.b64encode(f"{data}:{sig}".encode("utf-8")).decode("utf-8")
    return token


def _verify_token(token):
    if len(AUTH_SECRET) < 32 or not isinstance(token, str) or len(token) > 512:
        return None
    try:
        raw = base64.b64decode(token.encode("utf-8")).decode("utf-8")
        parts = raw.split(":")
        if len(parts) != 4:
            return None
        phone, expiry_str, epoch, sig = parts
        if not re.fullmatch(r"[0-9]{10}", phone) or int(expiry_str) <= time.time():
            return None
        data = f"{phone}:{expiry_str}:{epoch}"
        expected_sig = hmac.new(AUTH_SECRET.encode("utf-8"), data.encode("utf-8"), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, expected_sig):
            return phone, epoch
    except Exception:
        pass
    return None


def _active_epoch(phone):
    url = os.environ["VIYA_DB_URL"].strip().rstrip("/")
    headers = {"apikey": os.environ["VIYA_PUBLISHABLE_KEY"].strip(),
               "x-viya-server": os.environ["VIYA_SERVER_TOKEN"]}
    req = Request(f"{url}/rest/v1/users?phone=in.({phone},91{phone})&deleted_at=is.null&select=session_epoch", headers=headers)
    with urlopen(req, timeout=7) as res:
        rows = json.loads(res.read())
    return rows[0]["session_epoch"] if len(rows) == 1 else None


def authenticated_phone(headers):
    scheme, _, token = headers.get("Authorization", "").partition(" ")
    session = _verify_token(token) if scheme == "Bearer" else None
    if not session:
        return None
    phone, epoch = session
    return phone if _active_epoch(phone) == epoch else None
