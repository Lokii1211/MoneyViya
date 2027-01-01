"""Offline tests. No external traffic or secrets."""
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'frontend' / 'api'))
import _account
import _session
from auth import index as auth

PHONE = "9112345678"


class AccountTests(unittest.TestCase):
    def test_bill_validation_and_guarded_update(self):
        def post(**fields):
            return _account.scoped_request(PHONE, dict(op="POST",table="bills_and_dues",data=fields))[3]
        for amount in (-1, 0, "2.333", "nan"):
            with self.assertRaises(ValueError):
                post(amount=amount, name="Internet")
        for invalid in (dict(name=" "),dict(due_date="2027-02-29"),dict(frequency="sometimes")):
            with self.assertRaises(ValueError):
                post(**dict({"name":"Internet","amount":1},**invalid))
        bill=post(name=" Internet ", amount="42.25", due_date=None)
        self.assertEqual((bill["name"],bill["frequency"],bill["phone"]), ("Internet","once",PHONE))
        payload=dict(op="PATCH",table="bills_and_dues",params="id=eq.demo&status=eq.pending&due_date=eq.2027-01-31",
                     data=dict(status="pending",due_date="2027-02-28"))
        filters=dict(_account.scoped_request(PHONE,payload)[2])
        self.assertEqual(filters["due_date"],"eq.2027-01-31")
        self.assertEqual(filters["phone"],f"in.({PHONE},91{PHONE})")
        with self.assertRaises(ValueError):
            _account.scoped_request(PHONE,dict(payload,params="status=eq.pending"))

    def test_connections_and_batch(self):
        data={"member_phone":"9000000001","relation":"Family","status":"accepted"}
        body=dict(op="POST",table="family_connections",data=data)
        saved=_account.scoped_request(PHONE,body)[3]
        self.assertEqual((saved["owner_phone"],saved["connection_type"],saved["status"]),(PHONE,"family","pending"))
        with self.assertRaises(ValueError):
            _account.scoped_request(PHONE,dict(body,data={"member_phone":PHONE}))
        filters=_account.scoped_request(PHONE,dict(op="PATCH",table="family_connections",params="id=eq.abc",data={"status":"accepted"}))[2]
        self.assertIn(("member_phone","eq."+PHONE),filters)
        self.assertIn(("status","eq.pending"),filters)
        split=dict(table="lending",op="POST",data=[dict(person_name=n,amount=42.35,reason="Split: lunch") for n in ("A","B")])
        with patch.object(_account,"urlopen",return_value=io.BytesIO(b"[]")) as write:
            _account.execute(PHONE,split,"https://example.invalid","test")
            rows=json.loads(write.call_args.args[0].data)
            self.assertEqual([r["user_phone"] for r in rows],[PHONE,PHONE])
            split["data"][1]["amount"]=-10
            with self.assertRaises(ValueError):
                _account.execute(PHONE,split,"https://example.invalid","test")
            write.assert_called_once()

    def setUp(self):
        current = patch.object(_session,"_active_epoch",return_value="fixture-epoch")
        current.start()
        self.addCleanup(current.stop)
        for m, key, val in [(auth,"SUPABASE_URL","https://example.invalid"),
                            (auth,"SUPABASE_KEY","dummy"), (auth,"AUTH_SECRET","x"*48),
                            (_session,"AUTH_SECRET","x"*48)]:
            mock = patch.object(m,key,val)
            mock.start()
            self.addCleanup(mock.stop)

    def call(self, payload, token=""):
        body = json.dumps(payload).encode()
        h = object.__new__(auth.handler)
        h.headers = {"Content-Length":str(len(body)), "Authorization":"Bearer "+token}
        h.rfile = io.BytesIO(body)
        result = []
        h._respond = lambda code, data: result.extend((code, data))
        h.do_POST()
        return result

    def test_register_login_verify(self):
        account = {}
        def create(data):
            account.update(data, session_epoch="fixture-epoch")
            return {**account, "mfa_secret":"private", "otp_code":"private"}
        payload = dict(action="register", phone="+91 "+PHONE, name="Fixture", password="fixture-123!",source="friend_challenge")
        with patch.object(auth, "_sb_fetch_user", side_effect=lambda _:account or None), patch.object(auth, "_sb_create_user", side_effect=create):
            status, result = self.call(payload)
            self.assertEqual(status, 200)
            self.assertEqual(account["language"], "en")
            self.assertEqual(account["signup_source"],"friend_challenge")
            self.assertNotIn("signup_source",result["user"])
            self.assertNotIn("preferred_language",account)
            self.assertFalse({"password_hash","otp_code","mfa_secret"}.intersection(result['user']))
            self.assertEqual(self.call(payload)[0],409)
            self.assertEqual(self.call(dict(payload, action="login",password="wrong"))[0],401)
            code, signed_in = self.call(dict(payload,action="login"))
            self.assertEqual(code,200)
            code, session = self.call({"action":"verify_session"}, signed_in['token'])
            self.assertEqual((code,session['user']['phone']),(200,PHONE))

    def test_unavailable_lookup_does_not_create_account(self):
        with patch.object(auth, "_sb_fetch_user", side_effect=RuntimeError()), patch.object(auth, "_sb_create_user") as insert:
            self.assertEqual(self.call(dict(action="register",phone=PHONE,name="Fixture",password="test-only"))[0],503)
            insert.assert_not_called()

    def test_session_required(self):
        with patch.object(_account,"execute") as execute:
            self.assertEqual(self.call({"action":"data"})[0],401)
            execute.assert_not_called()

    def test_retired_session_is_rejected(self):
        old = _session._generate_token(PHONE, "old-epoch")
        with patch.object(_account, "execute") as execute:
            self.assertEqual(self.call({"action":"data"}, old)[0],401)
            execute.assert_not_called()

    def test_row_scope_and_identity(self):
        _,_,query,_ = _account.scoped_request(PHONE,dict(op="DELETE",table="transactions",params="id=eq.1"))
        self.assertIn(("phone",f"in.({PHONE},91{PHONE})"),query)
        _,_,_,data = _account.scoped_request(PHONE,dict(op="POST",table="transactions",data=dict(amount=15,type="income")))
        self.assertEqual(data["phone"],PHONE)

    def test_retry_confirms_only_the_same_entry(self):
        body = dict(op="POST",table="transactions",requestId="a"*36,data=dict(amount=20,type="expense"))
        _,_,_,saved = _account.scoped_request(PHONE,body)
        conflict = _account.HTTPError("https://example.invalid",409,"duplicate",{},None)
        def retry(request,timeout):
            if request.method == "POST":
                raise conflict
            self.assertIn(saved["dedup_hash"],request.full_url)
            self.assertIn(PHONE,request.full_url)
            return io.BytesIO(json.dumps([saved]).encode())
        with patch.object(_account,"urlopen",side_effect=retry):
            self.assertEqual(_account.execute(PHONE,body,"https://example.invalid","dummy"),[saved])
            body["data"]["amount"]=21
            with self.assertRaises(ValueError):
                _account.execute(PHONE,body,"https://example.invalid","dummy")

    def test_routine_requires_consent_and_uses_session_identity(self):
        token = _session._generate_token(PHONE, "fixture-epoch")
        body = dict(action="routine",task="join",value="fixture@example.invalid",phone="0000000561")
        self.assertEqual(self.call(body)[0],401)
        self.assertEqual(self.call(body,token)[0],400)
        self.assertEqual(self.call(dict(body,consent=True,value="bad"),token)[0],400)
        def fake(req,timeout):
            self.assertEqual(json.loads(req.data)["p_phone"],PHONE)
            return io.BytesIO(b'{"joined":true}')
        with patch.dict(auth.os.environ,{"VIYA_SERVER_TOKEN":"fixture"}), patch.object(auth.urllib.request,"urlopen",side_effect=fake):
            code, data = self.call(dict(body,consent=True),token)
            self.assertEqual(code,200)
            self.assertTrue(data['state']['joined'])
            self.assertNotIn(body['value'],json.dumps(data))

    def test_dashboard_uses_signed_in_owner_and_one_rpc(self):
        token = _session._generate_token(PHONE, "fixture-epoch")
        body = dict(action="home",phone="0000000561")
        self.assertEqual(self.call(body)[0],401)
        def fake(req,timeout):
            self.assertTrue(req.full_url.endswith("/rpc/viya_home"))
            self.assertEqual(json.loads(req.data),{"p_phone":PHONE})
            return io.BytesIO(b'{"daily":[]}')
        with patch.dict(auth.os.environ,{"VIYA_SERVER_TOKEN":"fixture"}), patch.object(auth.urllib.request,"urlopen",side_effect=fake) as rpc:
            self.assertEqual(self.call(body,token),[200,{"ok":True,"dashboard":{"daily":[]}}])
            rpc.assert_called_once()

    def test_goal_conditional_update(self):
        body=dict(op="PATCH",table="goals",params="id=eq.10&current_amount=eq.19.10&status=eq.active",
                  data=dict(current_amount=20,status="achieved"))
        _,_,filters,_=_account.scoped_request(PHONE,body)
        self.assertIn(("current_amount","eq.19.10"),filters)
        self.assertIn(("phone",f"in.({PHONE},91{PHONE})"),filters)
        with self.assertRaises(ValueError):
            _account.scoped_request(PHONE,dict(body,data={"current_amount":-10}))

    def test_external_messaging_disabled(self):
        import whatsapp, whatsapp_client
        with patch.object(auth.urllib.request,'urlopen',side_effect=AssertionError("unexpected network")):
            self.assertFalse(whatsapp_client.send_message(PHONE,"test"))
            for method in ("do_GET","do_POST"):
                h=object.__new__(whatsapp.handler)
                result=[]
                h.send_response=result.append
                h.send_header=lambda *_:None
                h.end_headers=lambda:None
                h.wfile=io.BytesIO()
                getattr(h,method)()
                self.assertEqual(result,[410])

    def test_invalid_records(self):
        for req in [dict(op="PATCH",table="users",data={"plan":"professional"}),
                    dict(op="DELETE",table="transactions"),
                    dict(op="GET",table="users",params="phone=eq.9111111111"),
                    dict(op="POST",table="transactions",data={"amount":-2,"type":"income"})]:
            with self.assertRaises(ValueError):
                _account.scoped_request(PHONE,req)

    def test_ledger_flow(self):
        token = _session._generate_token(PHONE,"fixture-epoch")
        saved = {"phone":PHONE, "type":"expense","amount":130, "id":"123"}
        def fake(req, timeout):
            self.assertEqual(req.get_header("Apikey"), "dummy")
            self.assertIsNone(req.get_header("Authorization"))
            if req.method=="POST":
                self.assertEqual(json.loads(req.data)["phone"],PHONE)
            else:
                self.assertIn(PHONE,req.full_url)
            return io.BytesIO(json.dumps([saved]).encode())
        with patch.object(_account,'urlopen',side_effect=fake):
            for body in [dict(op="POST",data=dict(amount=130,type="expense")),
                         dict(op="GET",params=f"phone=eq.{PHONE}&order=created_at.desc,id.desc&limit=200&offset=0"),
                         dict(op="DELETE",params="id=eq.123")]:
                code,result=self.call(dict(body,action="data",table="transactions"),token)
                self.assertEqual(code,200)
                self.assertEqual(result["rows"],[saved])


if __name__ == "__main__":
    unittest.main()
