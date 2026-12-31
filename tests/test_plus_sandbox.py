"""No external traffic. Simulate Razorpay's test API contract."""
import hashlib
import hmac
import json
from pathlib import Path
import sqlite3
import sys
import time
import unittest

import httpx

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from plus_sandbox import Sandbox

RUN='qa-b002f00ba412de03'


class SandboxChecks(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.sandbox=Sandbox(self.db,'rzp_test_sample','sample','plan_sample',httpx.MockTransport(self.provider))
        self.addCleanup(self.sandbox.http.close)
        self.plan=dict(id='plan_sample',period='monthly',interval=1,item=dict(currency='INR',amount=14900))
        self.sub=dict(id='sub_sample',plan_id='plan_sample',notes={'viya_qa':RUN},quantity=1,paid_count=1,
                      status='active',current_end=int(time.time())+86400)
        self.payment=dict(id='pay_sample',status='captured',amount=14900,currency='INR',amount_refunded=0)
        self.created=0
        self.timeout=False

    def provider(self,request):
        self.assertEqual(request.url.host,'api.razorpay.com')
        path=request.url.path
        if path=='/v1/plans/plan_sample':
            return httpx.Response(200,json=self.plan)
        if path=='/v1/subscriptions':
            self.assertEqual(request.method,'POST')
            self.assertFalse(json.loads(request.content)['customer_notify'])
            self.created+=1
            if self.timeout:
                raise httpx.ReadTimeout('uncertain')
        elif path=='/v1/payments/pay_sample':
            return httpx.Response(200,json=self.payment)
        elif path=='/v1/subscriptions/sub_sample/cancel':
            self.assertEqual(request.method,'POST')
            self.sub['status']='cancelled'
        else:
            self.assertEqual(path,'/v1/subscriptions/sub_sample')
        return httpx.Response(200,json=self.sub)

    def deliver(self,invalid=False):
        event=dict(event='subscription.charged',payload=dict(subscription={'entity':self.sub},payment={'entity':self.payment}))
        raw=json.dumps(event).encode()
        sig=hmac.new(b'fixture',raw,hashlib.sha256).hexdigest()
        return self.sandbox.record_charge(raw+b' ' if invalid else raw,sig,'fixture')

    def test_reject_live(self):
        with self.assertRaises(ValueError):
            Sandbox(self.db,'rzp_live_sample','sample','plan_sample')

    def test_wrong_plan_price(self):
        self.plan['item']['amount']=149
        with self.assertRaises(ValueError):
            self.sandbox.create(RUN)
        self.assertEqual(self.created,0)

    def test_retry_and_cancel(self):
        self.sandbox.create(RUN)
        self.sandbox.create(RUN)
        self.assertEqual(self.created,1)
        self.assertFalse(self.sandbox.active(RUN))
        self.assertTrue(self.deliver())
        self.assertFalse(self.deliver())
        self.assertTrue(self.sandbox.active(RUN))
        self.assertEqual(self.sandbox.cancel(RUN)['status'],'cancelled')
        self.assertFalse(self.sandbox.active(RUN))
        self.assertFalse(self.deliver())

    def test_uncertain_create(self):
        self.timeout=True
        with self.assertRaises(httpx.ReadTimeout):
            self.sandbox.create(RUN)
        with self.assertRaises(ValueError):
            self.sandbox.create(RUN)
        self.assertEqual(self.created,1)

    def test_reject_modified_or_misrouted(self):
        self.sandbox.create(RUN)
        with self.assertRaises(ValueError):
            self.deliver(True)
        self.sub['id']='sub_different'
        with self.assertRaises(ValueError):
            self.deliver()

    def test_refund_and_expiry(self):
        self.sandbox.create(RUN)
        self.assertTrue(self.deliver())
        self.payment['amount_refunded']=14900
        self.assertFalse(self.sandbox.active(RUN))
        self.payment['amount_refunded']=0
        self.sub['current_end']=1
        self.assertFalse(self.sandbox.active(RUN))

    def test_uncaptured_payment(self):
        self.sandbox.create(RUN)
        self.payment['status']='authorized'
        with self.assertRaises(ValueError):
            self.deliver()


if __name__=='__main__':
    unittest.main()
