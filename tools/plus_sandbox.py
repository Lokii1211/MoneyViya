"""Viya Plus pre-launch checks. Test-mode only, no production accounts or entitlements."""
import argparse
import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
from urllib.parse import urlsplit

import httpx

PRICE = 14900
CYCLES = 12


def identifier(value, prefix):
    if not isinstance(value, str) or not re.fullmatch(prefix + r'_[a-zA-Z0-9]{1,64}', value):
        raise ValueError("Unexpected provider identifier")
    return value


class Sandbox:
    def __init__(self, database, key, secret, plan, transport=None):
        if not re.fullmatch(r'rzp_test_[a-zA-Z0-9]+', key) or not secret:
            raise ValueError("Requires Razorpay test credentials")
        self.plan = identifier(plan, 'plan')
        self.db = database
        self.db.execute("create table if not exists attempts (run text primary key, sub text unique, plan text)")
        self.db.execute("create table if not exists receipts (payment text primary key, sub text, until_ts integer)")
        self.http = httpx.Client(base_url='https://api.razorpay.com/v1/', auth=(key,secret),
                                 timeout=10, trust_env=False, follow_redirects=False, transport=transport)

    def request(self, method, path, body=None):
        response = self.http.request(method, path, json=body)
        if not response.is_success:
            raise RuntimeError(f"Provider returned HTTP {response.status_code}. Check the test dashboard.")
        return response.json()

    def check_plan(self):
        data = self.request('GET','plans/'+self.plan)
        item = data['item']
        if (data['id'], data['period'], data['interval'], item['currency'], item['amount']) != (
                self.plan, 'monthly', 1, 'INR', PRICE):
            raise ValueError('Expected a monthly INR 149 test plan')

    def lookup(self, run):
        row = self.db.execute('select sub from attempts where run=? and plan=?',(run,self.plan)).fetchone()
        if not row or not row[0]:
            raise ValueError("Missing or uncertain attempt. Reconcile with the test dashboard before retrying.")
        return identifier(row[0], 'sub')

    def create(self, run):
        if not re.fullmatch(r'qa-[a-f0-9]{16}',run):
            raise ValueError('Use an opaque QA attempt ID')
        self.check_plan()
        # Commit before calling create. A timeout must never auto-create a second mandate.
        with self.db:
            inserted = self.db.execute('insert or ignore into attempts values (?,null,?)',(run,self.plan))
        if inserted.rowcount:
            result = self.request('POST','subscriptions',dict(plan_id=self.plan,total_count=CYCLES,
                quantity=1,customer_notify=False,expire_by=int(time.time())+1800,notes={'viya_qa':run}))
            sub = identifier(result['id'],'sub')
            if result['plan_id'] != self.plan:
                raise ValueError('Wrong subscription plan')
            with self.db:
                self.db.execute('update attempts set sub=? where run=?',(sub,run))
        return self.fetch(run)

    def fetch(self, run):
        sub=self.lookup(run)
        current=self.request('GET','subscriptions/'+sub)
        if (current['id'],current['plan_id'],current['quantity'],current['notes']['viya_qa']) != (
                sub,self.plan,1,run):
            raise ValueError('Unexpected subscription')
        return current

    def cancel(self,run):
        current=self.fetch(run)
        if current['status'] in ('cancelled','completed','expired'):
            return current
        self.request('POST','subscriptions/'+current['id']+'/cancel',dict(cancel_at_cycle_end=False))
        return self.fetch(run)

    def record_charge(self,raw,signature,webhook_secret):
        if not webhook_secret or not isinstance(raw,bytes) or not isinstance(signature,str):
            raise ValueError('Missing signature data')
        expected=hmac.new(webhook_secret.encode(),raw,hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature,expected):
            raise ValueError('Invalid webhook signature')
        event=json.loads(raw)
        if event.get('event') != 'subscription.charged':
            return False
        data=event['payload']
        sub=data['subscription']['entity']
        payment=data['payment']['entity']
        run=sub['notes']['viya_qa']
        if sub['id']!=self.lookup(run) or sub['plan_id']!=self.plan:
            raise ValueError('Wrong subscription')
        pid=identifier(payment['id'],'pay')
        if (payment['status'],payment['amount'],payment['currency'])!=('captured',PRICE,'INR'):
            raise ValueError('Expected a captured test payment')
        current=self.fetch(run)
        if (current['status']!='active' or current['paid_count']<1 or
                current['current_end']!=sub['current_end'] or current['current_end']<=time.time()):
            return False
        checked=self.request('GET','payments/'+pid)
        if (checked['id'],checked['status'],checked['amount'],checked['currency'],checked['amount_refunded'])!=(
                pid,'captured',PRICE,'INR',0):
            return False
        with self.db:
            return self.db.execute('insert or ignore into receipts values (?,?,?)',
                                   (pid,sub['id'],current['current_end'])).rowcount==1

    def active(self,run):
        current=self.fetch(run)
        if current['status']!='active' or not current['current_end'] or current['current_end']<=time.time():
            return False
        row=self.db.execute('select payment from receipts where sub=? and until_ts=?',
                            (current['id'],current['current_end'])).fetchone()
        if not row:
            return False
        payment=self.request('GET','payments/'+identifier(row[0],'pay'))
        return (payment['id'],payment['status'],payment['amount_refunded'],payment['amount'],payment['currency'])==(
            row[0],'captured',0,PRICE,'INR')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['plan','create','status','cancel','receipt'])
    parser.add_argument('--run')
    args=parser.parse_args()
    os.umask(0o077)
    with sqlite3.connect(os.path.expanduser('~/.viya-test-payments.sqlite3')) as db:
        sandbox=Sandbox(db,os.getenv('RZP_TEST_KEY_ID',''),os.getenv('RZP_TEST_KEY_SECRET',''),
                        os.getenv('RZP_TEST_PLAN_ID',''))
        if args.action=='plan':
            sandbox.check_plan()
            print('Monthly INR 149 test plan matched.')
        elif args.action=='receipt':
            import sys
            ok=sandbox.record_charge(sys.stdin.buffer.read(512000), os.getenv('RZP_TEST_SIGNATURE'),
                                     os.getenv('RZP_TEST_WEBHOOK_SECRET'))
            print('New test receipt recorded' if ok else 'No new receipt')
        elif args.action=='create':
            current=sandbox.create(args.run or '')
            url=current.get('short_url') or ''
            if current['status']=='created' and urlsplit(url).scheme=='https' and urlsplit(url).hostname in (
                    'rzp.io','razorpay.com'):
                print('Test checkout only',url)
            else:
                print('Check the test subscription in the Razorpay dashboard.')
        elif args.action=='cancel':
            print('Test subscription',sandbox.cancel(args.run)['status'])
        else:
            print('Current simulated access',sandbox.active(args.run))
