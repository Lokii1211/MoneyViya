"""
Viya V3 — SMS Processor
=========================
Vercel Serverless: api/sms/process.py → /api/sms/process
Parses bank SMS messages → auto-logs expenses
"""

import os
import json
import re
from http.server import BaseHTTPRequestHandler
from datetime import datetime

SUPABASE_URL = os.getenv("VIYA_DB_URL", "").strip().rstrip("/")
SUPABASE_KEY = os.getenv("VIYA_PUBLISHABLE_KEY", "").strip() if os.getenv("VIYA_SERVER_TOKEN") else ""

# Bank SMS patterns (Indian banks)
SMS_PATTERNS = [
    # Debit patterns
    r"(?:debited|spent|paid|purchase|txn|transaction)\D*(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)",
    r"(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)\s*(?:debited|spent|deducted|withdrawn)",
    r"(?:debit)\D*(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)",
    # Credit patterns
    r"(?:credited|received|refund)\D*(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)",
    r"(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)\s*(?:credited|received|deposited)",
    # UPI patterns
    r"(?:upi|imps|neft)\D*(?:rs\.?|inr|₹)\s*([\d,]+\.?\d*)",
]

MERCHANT_CATEGORIES = {
    "zomato": "food", "swiggy": "food", "uber eats": "food", "dominos": "food",
    "uber": "transport", "ola": "transport", "rapido": "transport",
    "amazon": "shopping", "flipkart": "shopping", "myntra": "shopping", "ajio": "shopping",
    "netflix": "entertainment", "spotify": "entertainment", "hotstar": "entertainment",
    "bigbasket": "groceries", "blinkit": "groceries", "zepto": "groceries", "dmart": "groceries",
    "pharmeasy": "health", "1mg": "health", "apollo": "health",
    "electricity": "bills", "airtel": "bills", "jio": "bills", "vi ": "bills",
    "paytm": "other", "phonepe": "other", "gpay": "other",
}


def parse_sms(sms_text):
    """Parse a bank SMS to extract transaction details"""
    text = sms_text.lower()
    amount = None
    tx_type = "expense"
    category = "other"
    merchant = ""

    # Check if credit or debit
    if any(w in text for w in ["credited", "received", "refund", "deposited"]):
        tx_type = "income"
    
    # Extract amount
    for pattern in SMS_PATTERNS:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            amount = float(match.group(1).replace(",", ""))
            break
    
    if not amount:
        return None

    # Extract merchant/category
    for merchant_key, cat in MERCHANT_CATEGORIES.items():
        if merchant_key in text:
            category = cat
            merchant = merchant_key.title()
            break
    
    # Try to extract merchant from "at" or "to" patterns
    if not merchant:
        at_match = re.search(r'(?:at|to|@)\s+([A-Za-z\s]+?)(?:\s+on|\s+ref|\s+\d)', sms_text)
        if at_match:
            merchant = at_match.group(1).strip()

    return {
        "amount": amount,
        "type": tx_type,
        "category": category,
        "merchant": merchant,
        "original_sms": sms_text[:200],
        "source": "sms",
        "date": datetime.now().strftime("%Y-%m-%d"),
    }


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        """Process single or batch SMS messages"""
        try:
            content_length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_length)
            data = json.loads(body) if body else {}

            import os, sys
            sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            from _session import authenticated_phone
            phone = authenticated_phone(self.headers)
            if not phone or data.get("phone") != phone:
                return self._respond(401, {"error": "Sign in again"})

            # Normalize messages list from various payload formats
            messages = data.get("messages") or data.get("batch") or []
            if not messages:
                single_body = data.get("sms_body") or data.get("body") or data.get("message")
                if single_body:
                    messages = [{"body": single_body, "sender": data.get("sender", ""), "received_at": data.get("received_at")}]

            if not phone or not messages:
                self._respond(400, {"error": "phone and message(s) required"})
                return

            results = []
            saved = 0

            for sms in messages:
                sms_text = sms.get("body", "") if isinstance(sms, dict) else str(sms)
                parsed = parse_sms(sms_text)

                if parsed:
                    parsed["phone"] = phone
                    # Save to Supabase
                    if self._save_expense(parsed):
                        saved += 1
                    results.append(parsed)

            self._respond(200, {
                "status": "ok",
                "processed": len(messages),
                "detected": len(results),
                "saved": saved,
                "transactions": results,
            })
        except Exception as e:
            self._respond(500, {"error": str(e)})

    def _save_expense(self, tx):
        if not SUPABASE_URL or not SUPABASE_KEY:
            return False
        try:
            import httpx
            with httpx.Client(timeout=5) as client:
                resp = client.post(
                    f"{SUPABASE_URL}/rest/v1/transactions",
                    json={
                        "phone": tx["phone"], "amount": tx["amount"], "category": tx["category"],
                        "description": tx.get("merchant") or "SMS Auto-detected",
                        "merchant": tx.get("merchant", ""),
                        "type": tx["type"], "source": "sms",
                    },
                    headers={
                        "apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""),
                        "Content-Type": "application/json", "Prefer": "return=minimal"
                    }
                )
                return resp.status_code in (200, 201)
        except Exception:
            return False

    def do_OPTIONS(self):
        self._respond(200, {})

    def _respond(self, status, data):
        origin = self.headers.get("Origin", "") if hasattr(self, "headers") and self.headers else ""
        allowed = origin if (origin in {"https://heyviya.vercel.app", "http://localhost:5173", "http://localhost:3000", "capacitor://localhost"} or origin.endswith(".vercel.app")) else "https://heyviya.vercel.app"
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", allowed)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
