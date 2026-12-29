import os
import hashlib
import hmac
import time
import re
import base64

AUTH_SECRET = os.getenv("AUTH_SECRET", "").strip()


def _generate_token(phone):
    if len(AUTH_SECRET) < 32:
        raise ValueError("Session service unavailable")
    expiry = int(time.time()) + (86400 * 30)  # 30 days
    data = f"{phone}:{expiry}"
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), data.encode("utf-8"), hashlib.sha256).hexdigest()
    token = base64.b64encode(f"{data}:{sig}".encode("utf-8")).decode("utf-8")
    return token


def _verify_token(token):
    if len(AUTH_SECRET) < 32 or not isinstance(token, str) or len(token) > 512:
        return None
    try:
        raw = base64.b64decode(token.encode("utf-8")).decode("utf-8")
        parts = raw.split(":")
        if len(parts) != 3:
            return None
        phone, expiry_str, sig = parts[0], parts[1], parts[2]
        if not re.fullmatch(r"[0-9]{10}", phone) or int(expiry_str) <= time.time():
            return None
        data = f"{phone}:{expiry_str}"
        expected_sig = hmac.new(AUTH_SECRET.encode("utf-8"), data.encode("utf-8"), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, expected_sig):
            return phone
    except Exception:
        pass
    return None


def authenticated_phone(headers):
    scheme, _, token = headers.get("Authorization", "").partition(" ")
    return _verify_token(token) if scheme == "Bearer" else None
