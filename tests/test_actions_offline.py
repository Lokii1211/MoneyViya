"""
Viya — Offline action-execution + duplicate-guard test
========================================================
The other harness (eval_rag.py) measures whether the LLM picks the right
ACTION — that needs the live Groq endpoint. THIS one tests the half that's
fully deterministic and needs no network or API quota: given an ACTION line,
does chat.py's execute_actions() write the right thing, and does the
recent_duplicate() guard actually stop a second identical log?

It imports chat.py directly and monkeypatches its Supabase layer (sb_get /
sb_post / sb_patch) with an in-memory fake DB that understands the handful of
PostgREST filters the code actually builds (eq./gte.). So it exercises the
REAL parsing and the REAL guard query string — including the quote()/window
logic — not a reimplementation.

Run:  python3 tests/test_actions_offline.py
Exit code is nonzero if anything fails, so it can gate a commit/CI.
"""

import os
import sys
from datetime import datetime, timedelta
from urllib.parse import unquote

API_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "api")
sys.path.insert(0, API_DIR)

import chat  # noqa: E402


class FakeDB:
    """Minimal in-memory PostgREST stand-in. Rows get a synthetic id and a
    created_at (utcnow) on insert unless one is supplied — matching the real
    table defaults the code relies on."""

    def __init__(self):
        self.tables = {}
        self._id = 0

    def post(self, table, data, upsert=False):
        row = dict(data)
        self._id += 1
        row.setdefault("id", self._id)
        row.setdefault("created_at", datetime.utcnow().isoformat())
        self.tables.setdefault(table, []).append(row)
        return row

    def patch(self, table, filt, data):
        return data

    def get(self, path):
        table, _, qs = path.partition("?")
        rows = self.tables.get(table, [])
        conds = []
        for part in qs.split("&"):
            if "=" not in part:
                continue
            k, v = part.split("=", 1)
            if k in ("select", "limit", "order"):
                continue
            if v.startswith("eq."):
                conds.append((k, "eq", unquote(v[3:])))
            elif v.startswith("gte."):
                conds.append((k, "gte", unquote(v[4:])))
        out = [r for r in rows if all(self._match(r, k, op, val) for k, op, val in conds)]
        return out

    @staticmethod
    def _match(row, key, op, val):
        actual = row.get(key)
        if actual is None:
            return False
        if op == "eq":
            return str(actual) == val
        if op == "gte":
            return str(actual) >= val
        return False

    def seed(self, table, row):
        self._id += 1
        row.setdefault("id", self._id)
        self.tables.setdefault(table, []).append(row)

    def count(self, table, **eq):
        return sum(1 for r in self.tables.get(table, []) if all(str(r.get(k)) == str(v) for k, v in eq.items()))


PHONE = "9000000009"
SHORT = "9000000009"
_results = []


def _check(name, cond, detail=""):
    _results.append((name, bool(cond), detail))
    print(f"  {'PASS' if cond else 'FAIL'}  {name}" + (f"  — {detail}" if detail and not cond else ""))


def with_fake(fn):
    """Run fn with chat's Supabase layer swapped for a fresh FakeDB."""
    db = FakeDB()
    orig = (chat.sb_get, chat.sb_post, chat.sb_patch)
    chat.sb_get, chat.sb_post, chat.sb_patch = db.get, db.post, db.patch
    try:
        return fn(db)
    finally:
        chat.sb_get, chat.sb_post, chat.sb_patch = orig


# ── Parser / column-mapping: the right ACTION line writes the right row ──
def test_parser():
    print("\n=== Parser → correct table + columns ===")

    def one(action_line, table, checks, seed=None):
        def run(db):
            if seed:
                for t, row in seed:
                    db.seed(t, row)
            chat.execute_actions([action_line], PHONE)
            rows = [r for r in db.tables.get(table, []) if r.get("phone") == SHORT or r.get("user_phone") == SHORT or table in ("habit_checkins",)]
            match = any(all(str(r.get(k)) == str(v) for k, v in checks.items()) for r in rows)
            _check(f"{action_line.split(':')[1]} → {table}", match,
                   f"looked for {checks} in {rows}")
        with_fake(run)

    one("ACTION:LOG_EXPENSE:500:Food:swiggy", "transactions",
        {"type": "expense", "amount": 500.0, "category": "Food", "description": "swiggy"})
    one("ACTION:LOG_INCOME:45000:Salary", "transactions",
        {"type": "income", "amount": 45000.0, "category": "Salary"})
    one("ACTION:CREATE_GOAL:Goa Trip:50000:2025-12-31", "goals",
        {"name": "Goa Trip", "target_amount": 50000.0})
    one("ACTION:CREATE_HABIT:Read daily:📖", "habits", {"name": "Read daily", "icon": "📖"})
    one("ACTION:LOG_HEALTH:8000:6:0", "health_logs", {"steps": 8000, "water_glasses": 6})
    one("ACTION:LOG_MEAL:Dosa:breakfast:250", "meals",
        {"name": "Dosa", "meal_type": "breakfast", "calories": 250})
    one("ACTION:LOG_LENDING:given:Rahul:20000:2:5", "lending",
        {"type": "given", "person_name": "Rahul", "amount": 20000.0, "interest_rate": 2.0})
    one("ACTION:SETTLE_LENDING:Rahul:20000:no", "transactions",
        {"type": "income", "amount": 20000.0, "category": "Loan Repayment"})
    one("ACTION:SETTLE_LENDING:Rahul:400:yes", "transactions",
        {"type": "income", "amount": 400.0, "category": "Interest Income"})
    one("ACTION:CREATE_BILL:Netflix:500:3:monthly:subscription", "bills_and_dues",
        {"name": "Netflix", "bill_type": "subscription", "amount": 500.0})
    one("ACTION:LOG_INVESTMENT:Axis Bluechip:mutual_fund:5000:yes", "investments",
        {"name": "Axis Bluechip", "investment_type": "mutual_fund", "invested_amount": 5000.0, "is_sip": True})
    one("ACTION:ADD_MEDICINE:BP Tablet:1 tab:21:00:daily", "medicines",
        {"name": "BP Tablet", "frequency": "daily"})
    one("ACTION:LOG_JOURNAL:Rough day at work:stressed", "journal", {"mood": "stressed"})
    one("ACTION:REMEMBER:landlord:Suresh", "viya_memory", {"content": "landlord: Suresh"})
    # CREATE_REMINDER writes the schema-correct columns (regression guard for
    # the reminder_date/is_active bug that silently dropped every reminder).
    one("ACTION:CREATE_REMINDER:Call mom:18:00:daily:", "user_reminders",
        {"title": "Call mom", "time": "18:00", "freq": "daily", "enabled": True})
    # MARK_HABIT needs an existing habit to match against.
    one("ACTION:MARK_HABIT:run", "habit_checkins", {"phone": SHORT, "status": "done"},
        seed=[("habits", {"phone": SHORT, "name": "Morning run", "current_streak": 3, "longest_streak": 5})])


# ── Duplicate guard: identical log within the window must be skipped ──
def test_duplicate_guard():
    print("\n=== Duplicate guard (recent_duplicate) ===")

    def repeat_expense(db):
        for _ in range(3):
            chat.execute_actions(["ACTION:LOG_EXPENSE:500:Food:swiggy"], PHONE)
        _check("expense logged 3x → 1 row", db.count("transactions", type="expense", amount=500.0, category="Food") == 1,
               f"rows={db.count('transactions', type='expense', amount=500.0, category='Food')}")
    with_fake(repeat_expense)

    def different_amount(db):
        chat.execute_actions(["ACTION:LOG_EXPENSE:500:Food:swiggy"], PHONE)
        chat.execute_actions(["ACTION:LOG_EXPENSE:300:Food:zomato"], PHONE)
        _check("different amounts → 2 rows", db.count("transactions", type="expense", category="Food") == 2)
    with_fake(different_amount)

    def income_dup(db):
        for _ in range(2):
            chat.execute_actions(["ACTION:LOG_INCOME:45000:Salary"], PHONE)
        _check("income logged 2x → 1 row", db.count("transactions", type="income", amount=45000.0) == 1)
    with_fake(income_dup)

    def meal_dup(db):
        for _ in range(2):
            chat.execute_actions(["ACTION:LOG_MEAL:Dosa:breakfast:250"], PHONE)
        _check("meal logged 2x → 1 row", db.count("meals", name="Dosa", meal_type="breakfast") == 1)
    with_fake(meal_dup)

    def outside_window(db):
        old = (datetime.utcnow() - timedelta(minutes=10)).isoformat()
        db.seed("transactions", {"phone": SHORT, "type": "expense", "amount": 500.0, "category": "Food", "created_at": old})
        chat.execute_actions(["ACTION:LOG_EXPENSE:500:Food:swiggy"], PHONE)
        _check("identical but >3min apart → 2 rows (not a dup)",
               db.count("transactions", type="expense", amount=500.0, category="Food") == 2,
               f"rows={db.count('transactions', type='expense', amount=500.0, category='Food')}")
    with_fake(outside_window)

    def dup_flag_surfaced(db):
        chat.execute_actions(["ACTION:LOG_EXPENSE:500:Food:swiggy"], PHONE)
        ex = chat.execute_actions(["ACTION:LOG_EXPENSE:500:Food:swiggy"], PHONE)
        _check("2nd identical returns duplicate:true", any(e.get("duplicate") for e in ex), f"executed={ex}")
    with_fake(dup_flag_surfaced)


def main():
    print(f"Offline action test — importing chat.py from {API_DIR}")
    test_parser()
    test_duplicate_guard()
    passed = sum(1 for _, ok, _ in _results if ok)
    total = len(_results)
    print(f"\n=== {passed}/{total} passed ({100 * passed / total:.0f}%) ===")
    if passed != total:
        print("Failures:")
        for name, ok, detail in _results:
            if not ok:
                print(f"  - {name}: {detail}")
        sys.exit(1)


if __name__ == "__main__":
    from unittest.mock import patch
    with patch.object(chat, "call_groq", return_value=('{"name":"Guitar","target":3000,"income":-4,"action":"SAVE"}',None)), patch.object(chat,"sb_post") as post:
        assert chat.plan_fields("Guitar ₹3000 in 3 months")=={"name":"Guitar","target":3000}
        post.assert_not_called()
    with patch.object(chat, "call_groq", return_value=("unstructured",None)):
        assert chat.plan_fields("I want to save")=={}
    with patch.object(chat,"get_context",return_value=""), patch.object(chat,"call_groq",return_value=("Saved!\nACTION:LOG_EXPENSE:500:Food:Dinner",None)), patch.object(chat,"execute_actions") as writes, patch.object(chat._intent_gate,"not_an_action",return_value=False):
        reply, actions=chat.process_message("9000000000","Considering dinner",review_money=True)
        assert not actions and "Nothing was logged" in reply
        writes.assert_not_called()
    with patch.object(chat,"get_context") as ctx, patch.object(chat,"sb_post",return_value={}), patch.object(chat,"call_groq",return_value=("Make a list.",None)) as llm:
        reply, actions=chat.process_message("9000000000","Give me one tip to avoid impulse shopping", [{"role":"user","content":"private sample"}], review_money=True)
        assert reply=="Make a list." and not actions
        ctx.assert_not_called()
        assert "private sample" not in str(llm.call_args)
    with patch.object(chat,"call_groq",return_value=("ACTION:CREATE_HABIT:Walk:X",None)), patch.object(chat,"execute_actions") as writes:
        reply,actions=chat.process_message("9000000000","One practical tip please")
        assert not actions and "Nothing was recorded" in reply
        writes.assert_not_called()
    with patch.object(chat,"sb_post",return_value={"user":{"name":"Sample"},"month_income":25000}) as rpc, patch.object(chat,"sb_get") as read, patch.object(chat._rag,"hybrid_search") as hybrid:
        assert "25,000" in chat.get_context("9000000000","Can you summarise my finances?")
        rpc.assert_called_once()
        read.assert_not_called()
        hybrid.assert_not_called()
    with patch.object(chat,"sb_post",return_value={"user":{"name":"Sample"}}), patch.object(chat,"sb_get",return_value=[]), patch.object(chat._rag,"hybrid_search",return_value=[]) as search:
        chat.get_context("9000000000","Find my previous bills")
        search.assert_called_once_with("9000000000","Find my previous bills","bills_and_dues",3,backfill=False)
    with patch.object(chat,"call_groq",return_value=("ACTION:CREATE_HABIT:Walk:X",None)),patch.object(chat,"get_context") as read,patch.object(chat,"sb_post") as write,patch.object(chat,"execute_actions") as actions:
        reply,executed=chat.process_message("9000000000","Bill CSV",document=True)
        assert not executed and "Nothing was recorded" in reply
        read.assert_not_called()
        write.assert_not_called()
        actions.assert_not_called()
    with patch.object(chat._rag,"knowledge_search",return_value=[dict(title="Emergency fund",content="Cash buffer")]),patch.object(chat,"call_groq",return_value=("Build in steps.",None)) as llm,patch.object(chat,"sb_post"):
        reply,executed=chat.process_message("9000000000","What is an emergency fund?")
        assert not executed and "Viya guide" in reply and "Cash buffer" in str(llm.call_args)
    with patch.object(chat._rag,"embed",return_value=[1]),patch.object(chat._rag,"_sb_get",return_value=[dict(id=1)]),patch.object(chat._rag,"_sb_rpc",return_value=[dict(id=2,similarity=.9),dict(id=1,similarity=.8),dict(id=3,similarity=.01)]) as vec,patch.object(chat._rag,"backfill_embeddings") as backfill:
        matches=chat._rag.hybrid_search("9000000000","Find previous lunch","transactions",3,backfill=False)
        assert [r["id"] for r in matches]==[1,2] and vec.call_args.args[1]["match_phone"]=="9000000000"
        backfill.assert_not_called()
    import io, json
    with patch.object(chat,"GROQ_API_KEY","test"),patch.object(chat.urllib.request,"urlopen") as vision:
        for amt in [42.35,0,-2,0.001]:
            output=json.dumps(dict(amount=amt,type="expense",category="Food",description="Tea"))
            vision.return_value=io.BytesIO(json.dumps({"choices":[{"message":{"content":output}}]}).encode())
            receipt,_=chat.call_groq_vision("synthetic")
            assert bool(receipt)==(amt==42.35)
    guides=[dict(id=1,title="Emergency fund",content="rainy day"),dict(id=2,title="Index fund"),dict(id=3,title="SIP")]
    with patch.object(chat._rag,"embed",return_value=None),patch.object(chat._rag,"_sb_get",side_effect=[[],guides]):
        assert chat._rag.knowledge_search("emergency fund",1,backfill=False)==guides[:1]
    with patch.object(chat,"sb_post") as write:
        for command in ["CREATE_REMINDER:Test:09:30:weekly:Funday","CREATE_REMINDER:Test:09:30:monthly:0",
                        "CREATE_REMINDER:Test:09:30:once:2020-10-01","LOG_HEALTH:0:0:0","LOG_HEALTH:0:-1:0"]:
            assert not chat.execute_actions(["ACTION:"+command],"9000000000")[0]["ok"]
        write.assert_not_called()
    print("Read-only files, guide, hybrid ranking and receipt validation passed")
    print("General advice isolation, action blocking and scoped context passed")
    print("Read-only plan extraction and AI financial action guard passed")
    main()
