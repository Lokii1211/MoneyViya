"""Server-owned account scope for the web client. No arbitrary REST passthrough."""
from datetime import date
import json
import hashlib
from urllib.error import HTTPError
import os
import re
from urllib.parse import parse_qsl, urlencode
from urllib.request import Request, urlopen

TABLES = set("""transactions goals habits habit_checkins notifications chat_history
user_reminders health_logs meals medicines medicine_checkins bills_and_dues investments
emails calendar_events viya_memory reviews journal subscriptions lending family_connections
users reminders""".split())
PROFILE = set("name age city occupation monthly_income daily_budget onboarding_complete language".split())
PUBLIC_PROFILE = PROFILE | {"id", "phone", "currency", "persona", "created_at", "monthly_expenses"}
CONFLICT = {"health_logs": "phone,log_date", "medicine_checkins": "medicine_id,checked_date"}
FILTERS = {"checked_date", "habit_id", "id", "active", "status", "log_date", "meal_date",
           "due_date", "event_date", "action_required", "is_handled", "type", "category",
           "created_at", "name", "medicine_id"}
ORDERS = {"id", "created_at", "time", "due_date", "start_time", "importance", "received_at", "checked_date", "log_date"}


def profile(row):
    return {k: v for k, v in row.items() if k in PUBLIC_PROFILE}


def scoped_request(phone, payload):
    table = payload["table"]
    op = payload["op"]
    if table not in TABLES or op not in ("GET", "POST", "PATCH", "DELETE", "UPSERT"):
        raise ValueError()
    if not re.fullmatch(r"[0-9]{10}", phone):
        raise ValueError()
    owner = "user_phone" if table == "lending" else "phone"
    query = []
    params = parse_qsl(payload.get("params", "").lstrip("?"), max_num_fields=20)
    data = dict(payload.get("data") or {})
    family = table == "family_connections"
    by_id = False
    for key, value in params:
        if key == "select" and value in ("*", "id", "checked_date", "phone"):
            continue
        if key == "or" and value == f"(phone.eq.{phone},phone.eq.91{phone})":
            continue
        if key in ("phone", "user_phone", "owner_phone", "member_phone"):
            if value != f"eq.{phone}":
                raise ValueError()
            if family and key in ("owner_phone", "member_phone"):
                query.append((key, value))
            continue
        if table == "goals" and key == "current_amount" and re.fullmatch(r"eq\.[0-9]{1,12}(\.[0-9]{1,2})?",value):
            query.append((key,value))
            continue
        if key in FILTERS and re.fullmatch(r"(eq|gte|lt|lte)\..{1,150}", value):
            if key == "id":
                if not re.fullmatch(r"eq\.[a-zA-Z0-9-]{1,64}", value):
                    raise ValueError()
                by_id = True
            query.append((key, value))
        elif key == "order" and all(x.split(".")[0] in ORDERS and x.endswith((".asc", ".desc")) for x in value.split(",")):
            query.append((key, value))
        elif key in ("limit", "offset") and value.isdigit() and 0 <= int(value) <= (1000 if key == "limit" else 100000):
            query.append((key, value))
        else:
            raise ValueError()

    if table == "users" and (op not in ("GET", "PATCH") or set(data) - PROFILE):
        raise ValueError()
    if op in ("PATCH", "DELETE") and not by_id and not (
        (table == "users" and op == "PATCH") or (op == "DELETE" and (
            table == "notifications" or (table == "habit_checkins" and "habit_id" in dict(query))))):
        raise ValueError()
    if "id" in data or any(k in data for k in ("password", "password_hash", "otp_code")):
        raise ValueError()
    if op == "UPSERT":
        if table not in CONFLICT:
            raise ValueError()
        query.append(("on_conflict", CONFLICT[table]))
    if table == "goals" and op in ("PATCH","POST"):
        for field in ("target_amount","current_amount"):
            if field in data and not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?",str(data[field])):
                raise ValueError()
        if op=="POST" and (float(data.get("target_amount",0))<=0 or not str(data.get("name","")).strip()):
            raise ValueError()
    if table == "bills_and_dues" and op in ("POST", "PATCH"):
        if op == "POST" or "amount" in data:
            price = str(data.get("amount", ""))
            if not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?", price) or float(price) <= 0:
                raise ValueError()
        if op == "POST" or "name" in data:
            name = data.get("name")
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 120:
                raise ValueError()
            data["name"] = name.strip()
        if data.get("due_date") is not None:
            day = data["due_date"]
            if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
                raise ValueError()
        if "frequency" in data and data["frequency"] not in ("once", "weekly", "monthly", "yearly"):
            raise ValueError()
        if op == "POST" and "frequency" not in data and data.get("bill_type") != "subscription":
            data["frequency"] = "once"
    if table == "transactions" and op == "PATCH":
        raise ValueError()
    if table == "users" and "daily_budget" in data:
        if not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?", str(data["daily_budget"])) or float(data["daily_budget"]) <= 0:
            raise ValueError()
    if op in ("POST", "UPSERT"):
        if table == "transactions":
            amount = str(data.get("amount", ""))
            if not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?", amount) or float(amount) <= 0:
                raise ValueError()
            if data.get("type") not in ("income", "expense") or set(data) - {"amount","category","type","description","phone"}:
                raise ValueError()
            request_id = payload.get("requestId")
            if request_id is not None:
                if not re.fullmatch(r"[a-f0-9-]{36}", request_id):
                    raise ValueError()
                data["dedup_hash"] = hashlib.sha256(f"web:{phone}:{request_id}".encode()).hexdigest()
        if family:
            if not re.fullmatch(r"[0-9]{10}", str(data.get("member_phone", ""))):
                raise ValueError()
            if data["member_phone"]==phone or set(data)-{"owner_phone","member_phone","status","relation","connection_type"}:
                raise ValueError()
            kind=data.get("connection_type") or ("friend" if data.get("relation")=="Friend" else "family")
            if kind not in ("family","friend"):
                raise ValueError()
            data.update(owner_phone=phone,status="pending",connection_type=kind,relation=kind.title())
        else:
            data[owner] = phone
    else:
        if any(k in data for k in ("phone", "owner_phone", "user_phone", "member_phone", "medicine_id", "habit_id")):
            raise ValueError()
        if family:
            if op == "PATCH":
                if set(data) != {"status"} or data["status"] not in ("accepted", "rejected", "declined"):
                    raise ValueError()
                query.extend([("member_phone", f"eq.{phone}"),("status","eq.pending")])
            else:
                query.append(("or", f"(owner_phone.eq.{phone},member_phone.eq.{phone})"))
        else:
            query.append((owner, f"in.({phone},91{phone})"))
    return table, op, query, data


def execute(phone, payload, url, key):
    if payload.get("table")=="lending" and payload.get("op")=="POST" and isinstance(payload.get("data"),list):
        parts=payload["data"]
        if not 1<=len(parts)<=100:
            raise ValueError()
        table,op,query,data="lending","POST",[],[]
        for part in parts:
            if not isinstance(part,dict) or set(part)!={"person_name","reason","amount"}:
                raise ValueError()
            if not re.fullmatch(r"[0-9]{1,10}(\.[0-9]{1,2})?",str(part["amount"])) or float(part["amount"])<=0:
                raise ValueError()
            if not all(isinstance(part[k],str) and 0<len(part[k].strip())<=240 for k in ("person_name","reason")):
                raise ValueError()
            data.append(dict(part,user_phone=phone,type="given",status="pending"))
    else:
        table, op, query, data = scoped_request(phone, payload)

    def send(resource, method, filters, values):
        headers = {"apikey": key, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""), "Content-Type": "application/json",
                   "Prefer": "return=representation" + (",resolution=merge-duplicates" if method == "UPSERT" else "")}
        req = Request(f"{url}/rest/v1/{resource}?{urlencode(filters)}", headers=headers,
                      method="POST" if method == "UPSERT" else method,
                      data=json.dumps(values).encode() if method in ("PATCH", "POST", "UPSERT") else None)
        with urlopen(req, timeout=12) as res:
            return json.loads(res.read() or b"[]")

    if op in ("POST", "UPSERT") and table in ("medicine_checkins", "habit_checkins"):
        parent, fk = ("medicines", "medicine_id") if table == "medicine_checkins" else ("habits", "habit_id")
        if not send(parent, "GET", [("id", "eq." + str(data[fk])), ("phone", "eq." + phone), ("select", "id")], {}):
            raise ValueError()
    try:
        rows = send(table, op, query, data)
    except HTTPError as exc:
        if exc.code != 409 or table != "transactions" or op != "POST" or not data.get("dedup_hash"):
            raise
        rows = send(table, "GET", [("phone", "eq." + phone), ("dedup_hash", "eq." + data["dedup_hash"])], {})
        if len(rows) != 1 or any(rows[0].get(k) != v for k, v in data.items()):
            raise ValueError() from None
    if table == "users":
        return [profile(row) for row in rows if not row.get("deleted_at")]
    for row in rows:
        row.pop("embedding", None)
        row.pop("fts", None)
    return rows
