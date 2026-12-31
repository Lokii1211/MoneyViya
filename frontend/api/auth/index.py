"""
Server-Side Authentication Handler for MoneyViya
Provides secure registration, password verification, and signed session tokens.
"""

import json
import sys
import os
import re
import hmac
import hashlib
import base64
import time
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import _account

SUPABASE_URL = os.getenv("VIYA_DB_URL", "").strip().rstrip("/")
SUPABASE_KEY = os.getenv("VIYA_PUBLISHABLE_KEY", "").strip() if os.getenv("VIYA_SERVER_TOKEN") else ""
AUTH_SECRET = os.getenv("AUTH_SECRET", "").strip()

ALLOWED_ORIGINS = {
    "https://heyviya.vercel.app",
    "http://localhost:5173",
    "http://localhost:3000",
    "https://localhost", "capacitor://localhost",
}


def _get_cors_origin(origin_header):
    if not origin_header:
        return "https://heyviya.vercel.app"
    if origin_header in ALLOWED_ORIGINS:
        return origin_header
    return "https://heyviya.vercel.app"


def _clean_phone(p):
    digits = re.sub(r"\D", "", str(p or ""))
    return digits[-10:] if re.fullmatch(r"(?:91)?[0-9]{10}", digits) else ""


def _hash_password(password, salt=None):
    if not salt:
        salt = base64.b64encode(os.urandom(16)).decode("utf-8")
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000)
    return f"pbkdf2_sha256${salt}${base64.b64encode(key).decode('utf-8')}"


def _verify_password(password, stored_hash):
    if not stored_hash or not password:
        return False
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 3:
            return False
        salt = parts[1]
        expected = _hash_password(password, salt)
        return hmac.compare_digest(stored_hash, expected)
    # Fallback to legacy SHA-256 (phone + password or password)
    legacy_hash1 = hashlib.sha256(password.encode("utf-8")).hexdigest()
    if hmac.compare_digest(stored_hash, legacy_hash1):
        return True
    return False


from _session import _generate_token, _verify_token, authenticated_phone


def _sb_fetch_user(phone):
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None
    url = f"{SUPABASE_URL}/rest/v1/users?phone=in.({phone},91{phone})&select=*"
    req = urllib.request.Request(
        url,
        headers={
            "apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""),

            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            rows = json.loads(r.read())
            if len(rows) > 1:
                raise RuntimeError("Account needs review")
            return rows[0] if rows else None
    except Exception:
        raise RuntimeError("Account lookup unavailable") from None


def _sb_create_user(data):
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None
    url = f"{SUPABASE_URL}/rest/v1/users"
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode("utf-8"),
        headers={
            "apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""),

            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            rows = json.loads(r.read())
            return rows[0] if rows else None
    except Exception as e:
        print(f"[AUTH] create user error: {e}")
        return None


def matches(user, phone, password):
    if not isinstance(password, str) or not 1 <= len(password) <= 256:
        return False
    stored = user.get("password_hash") or user.get("password") or ""
    legacy = hashlib.sha256((phone + password).encode("utf-8")).hexdigest()
    return hmac.compare_digest(stored, legacy) or _verify_password(password, stored)


class handler(BaseHTTPRequestHandler):
    def _send_cors(self):
        origin = self.headers.get("Origin", "")
        self.send_header("Access-Control-Allow-Origin", _get_cors_origin(origin))
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Vary", "Origin")

    def _respond(self, status, payload):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json")
        self._send_cors()
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        # Readiness exposes only the outcome of a non-personal server grant check.
        try:
            if not SUPABASE_KEY or not SUPABASE_URL or len(AUTH_SECRET) < 32:
                return self._respond(503, {"ready": False})
            req = urllib.request.Request(SUPABASE_URL + "/rest/v1/rpc/viya_backend_ready",
                data=b"{}", method="POST", headers={"Content-Type":"application/json",
                "apikey": SUPABASE_KEY, "x-viya-server": os.environ["VIYA_SERVER_TOKEN"]})
            with urllib.request.urlopen(req, timeout=7) as res:
                if json.loads(res.read()) is True:
                    return self._respond(200, {"ready": True})
        except Exception:
            pass
        return self._respond(503, {"ready": False})

    def do_POST(self):
        if not (SUPABASE_URL and SUPABASE_KEY and len(AUTH_SECRET) >= 32):
            return self._respond(503, {"ok": False, "error": "Sign-in is unavailable. Please try later."})
        try:
            return self._handle()
        except (ValueError, TypeError, KeyError, AttributeError):
            return self._respond(400, {"ok": False, "error": "Invalid request"})
        except Exception:
            return self._respond(503, {"ok": False, "error": "Could not reach your account. Please retry."})

    def _handle(self):
        content_len = int(self.headers.get("Content-Length", 0))
        if not 0 < content_len <= 2000000:
            raise ValueError()
        body = self.rfile.read(content_len) if content_len > 0 else b"{}"
        try:
            payload = json.loads(body.decode("utf-8"))
        except Exception:
            payload = {}

        action = payload.get("action")
        if action in ("data", "change_password", "verify_session", "plan_vote", "delete_account", "routine", "home"):
            phone = authenticated_phone(self.headers)
            if not phone:
                return self._respond(401, {"ok": False, "error": "Please sign in again."})
            if action == "home":
                req = urllib.request.Request(SUPABASE_URL + "/rest/v1/rpc/viya_home",
                    data=json.dumps({"p_phone":phone}).encode(), method="POST",
                    headers={"apikey":SUPABASE_KEY,"x-viya-server":os.environ["VIYA_SERVER_TOKEN"],
                             "Content-Type":"application/json"})
                with urllib.request.urlopen(req,timeout=10) as res:
                    dashboard = json.loads(res.read())
                return self._respond(200, {"ok":True, "dashboard":dashboard})
            if action in ("routine", "plan_vote"):
                task = "plan" if action == "plan_vote" else payload.get("task")
                value = payload.get("choice" if task == "plan" else "value")
                if task not in ("read", "no_spend", "undo", "plan", "join", "leave"):
                    raise ValueError()
                if task == "plan" and value not in ("plus_149", "lower_price", "free"):
                    raise ValueError()
                if task == "join":
                    if (payload.get("consent") is not True or not isinstance(value, str) or
                            not 5 <= len(value) <= 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+",value)):
                        raise ValueError()
                if task in ("no_spend", "undo") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}",value or ""):
                    raise ValueError()
                req = urllib.request.Request(SUPABASE_URL + "/rest/v1/rpc/viya_routine",
                    data=json.dumps({"p_phone":phone,"p_action":task,"p_value":value}).encode(), method="POST",
                    headers={"apikey":SUPABASE_KEY,"x-viya-server":os.environ["VIYA_SERVER_TOKEN"],
                             "Content-Type":"application/json"})
                with urllib.request.urlopen(req,timeout=10) as res:
                    state = json.loads(res.read())
                return self._respond(200, {"ok":True, "state":state})
            if action == "delete_account":
                user = _sb_fetch_user(phone)
                if not user or not matches(user, phone, payload.get("currentPassword")):
                    return self._respond(403, {"ok": False, "error": "Check your password."})
                # Only a verified server-side database transaction can remove a whole account.
                req = urllib.request.Request(f"{SUPABASE_URL}/rest/v1/rpc/viya_delete_my_account",
                    data=json.dumps({"account_phone": phone}).encode(), method="POST",
                    headers={"apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""), "Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=15) as response:
                    if json.loads(response.read()) is not True:
                        raise RuntimeError()
                return self._respond(200, {"ok": True})
            if action == "data":
                rows = _account.execute(phone, payload, SUPABASE_URL, SUPABASE_KEY)
                return self._respond(200, {"ok": True, "rows": rows})
            user = _sb_fetch_user(phone)
            if not user or user.get("deleted_at"):
                return self._respond(401, {"ok": False, "error": "Please sign in again."})
            if action == "verify_session":
                return self._respond(200, {"ok": True, "user": _account.profile(user)})
            if not matches(user, phone, payload.get("currentPassword")):
                return self._respond(403, {"ok": False, "error": "Current password is incorrect."})
            new = payload.get("newPassword")
            if not isinstance(new, str) or not 8 <= len(new) <= 256:
                raise ValueError()
            req = urllib.request.Request(f"{SUPABASE_URL}/rest/v1/users?phone=eq.{user['phone']}",
                data=json.dumps({"password_hash": _hash_password(new)}).encode(), method="PATCH",
                headers={"apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""),
                         "Content-Type": "application/json", "Prefer": "return=representation"})
            with urllib.request.urlopen(req, timeout=10) as response:
                changed = json.loads(response.read())
                if len(changed) != 1:
                    raise RuntimeError()
            return self._respond(200, {"ok": True, "token": _generate_token(phone, changed[0]["session_epoch"])})

        if action == "login":
            phone = _clean_phone(payload.get("phone"))
            password = payload.get("password", "")
            if len(phone) < 10 or not password:
                self._respond(400, {"ok": False, "error": "Phone and password required"})
                return

            user = _sb_fetch_user(phone)
            if user and not user.get("deleted_at") and matches(user, phone, password):
                token = _generate_token(phone, user["session_epoch"])
                self._respond(200, {"ok": True, "user": _account.profile(user), "token": token})
                return

            self._respond(401, {"ok": False, "error": "Check your phone number and password"})
            return

        elif action == "register":
            phone = _clean_phone(payload.get("phone"))
            name = payload.get("name", "").strip()
            password = payload.get("password", "")
            if len(phone) < 10 or not name or len(name)>80 or not isinstance(password, str) or not 8 <= len(password) <= 256:
                self._respond(400, {"ok": False, "error": "Enter a name, 10-digit phone and at least 8 password characters"})
                return

            existing = _sb_fetch_user(phone)
            if existing:
                self._respond(409, {"ok": False, "error": "An account with this phone already exists"})
                return

            hashed = _hash_password(password)
            user_data = {
                "phone": phone,
                "name": name,
                "password_hash": hashed,
                "monthly_income": 0,
                "monthly_expenses": 0,
                "language": "en",
                "currency": "INR",
            }
            source = payload.get('source')
            if source in ('direct','home','calculator','challenge','friend_challenge','android_beta','tamil_demo','student_demo','github'):
                user_data['signup_source'] = source
            created = _sb_create_user(user_data)
            if created:
                token = _generate_token(phone, created["session_epoch"])
                self._respond(200, {"ok": True, "user": _account.profile(created), "token": token})
                return
            self._respond(500, {"ok": False, "error": "Could not create user"})
            return

        self._respond(400, {"ok": False, "error": "Invalid action"})
