"""Exercise authenticated dashboard reads and concurrent check-in writes on a disposable GitHub runner only.
Bridge PostgREST calls to real Postgres. No hosted API, remote network or production data.
"""
import asyncio
import concurrent.futures
import io
import json
import os
from pathlib import Path
import secrets
import sys
import threading
import time
from unittest.mock import patch

import psycopg

if os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted" or os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Requires a disposable CI database")
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "frontend/api"))
os.environ.update(AUTH_SECRET=secrets.token_hex(32), VIYA_DB_URL="https://fixture.invalid",
                  VIYA_PUBLISHABLE_KEY="fixture", VIYA_SERVER_TOKEN="fixture")
import _session
from auth import index as auth

dsn = "postgresql://postgres:isolated-fixture@127.0.0.1:5432/viya_fixture"
local = threading.local()
COUNT = 1100
setup = """
create role anon;
create role authenticated;
create role viya_gateway noinherit login password 'ephemeral-only';
grant anon to viya_gateway;
create table users(phone text primary key,name text,daily_budget numeric,deleted_at timestamp,session_epoch text);
create table transactions(id serial primary key,phone text,created_at timestamp default (now() at time zone 'UTC'),type text,amount numeric(16,2),description text,category text,dedup_hash text unique);
create table habits(id serial primary key,phone text,current_streak int);
create table habit_checkins(phone text,habit_id int,checked_date date);
create table goals(id serial primary key,phone text,name text,icon text,current_amount real,target_amount real,deadline text,status text);
create table user_reminders(phone text,title text,enabled boolean, freq text, weekday text,month_date int,fire_date date,time time);
create table bills_and_dues(phone text,name text,bill_type text,amount numeric,status text,due_date date);
insert into users select lpad(i::text,10,'0'),'Fixture '||i,500,null,'test-'||i from generate_series(1,1100) i;
insert into transactions(phone,type,amount,created_at,category,description)
select phone,'expense',42.35,(now() at time zone 'UTC')-make_interval(days=>n),'Food','Tea' from users cross join generate_series(0,89) n;
insert into habits(phone,current_streak) select phone,3 from users;
insert into goals(phone,name,current_amount,target_amount,status) select phone,'Cycle',11.50,1200,'active' from users;
grant select on all tables in schema public to anon;
"""
with psycopg.connect(dsn) as conn:
    conn.execute(setup)
    conn.execute((root/'database/02_server_scope.sql').read_text().split('create or replace function public.viya_delete_my_account')[0])
    conn.execute("insert into viya_private.server_access values ('production',encode(sha256(convert_to('fixture','UTF8')),'hex'))")
    for t in ('users','transactions','habits','habit_checkins','goals','user_reminders','bills_and_dues'):
        conn.execute(f'alter table {t} enable row level security')
        conn.execute(f'create policy server on {t} for select to anon using ((select viya_private.backend_request()))')
    for name in ['07_daily_checkins.sql','08_home.sql']:
        conn.execute((root/'database'/name).read_text())
    conn.execute('grant usage on sequence transactions_id_seq to anon')
    conn.execute('grant insert on transactions to anon')
    conn.execute('create policy writer on transactions for insert to anon with check ((select viya_private.backend_request()))')
    conn.execute('analyze')
    conn.execute('set local role anon')
    assert not conn.execute('select 1 from users limit 1').fetchone()


def connect():
    db = psycopg.connect(dsn, autocommit=True)
    db.execute('set role anon')
    db.execute("select set_config('request.headers',%s,false)",(json.dumps({'x-viya-server':'fixture'}),))
    local.conn = db


def epoch(phone):
    return local.conn.execute('select session_epoch from users where phone=%s and deleted_at is null',(phone,)).fetchone()[0]


def bridge(request, timeout):
    payload = json.loads(request.data)
    phone = payload['p_phone']
    if request.full_url == 'https://fixture.invalid/rest/v1/rpc/viya_home':
        result = local.conn.execute('select public.viya_home(%s)::text',(phone,)).fetchone()[0]
    else:
        assert request.full_url == 'https://fixture.invalid/rest/v1/rpc/viya_routine'
        result = local.conn.execute('select public.viya_routine(%s,%s,%s)::text',
                                    (phone,payload['p_action'],payload['p_value'])).fetchone()[0]
    return io.BytesIO(result.encode())


def submit(i, payload):
    phone = str(i).zfill(10)
    token = _session._generate_token(phone, 'test-'+str(i))
    body = json.dumps(payload).encode()
    h = object.__new__(auth.handler)
    h.headers = {"Authorization":"Bearer "+token,"Content-Length":str(len(body))}
    h.rfile = io.BytesIO(body)
    response = []
    h._respond = lambda code,data: response.extend((code,data))
    h.do_POST()
    assert response[0] == 200, response[0]
    return response[1]


def one(i):
    d = submit(i, {'action':'home'})['dashboard']
    assert d['name']=='Fixture '+str(i) and len(d['recent_transactions'])==12
    assert d['daily'] and all(day['paise']==4235 for day in d['daily'])
    assert d['goals'][0]['current_amount']==11.50 and d['habits'][0]['current_streak']==3
    return time.perf_counter()


async def run(pool):
    loop = asyncio.get_running_loop()
    start = time.perf_counter()
    results = await asyncio.gather(*(loop.run_in_executor(pool,one,i) for i in range(1,COUNT+1)),return_exceptions=True)
    elapsed = time.perf_counter()-start
    ok = sorted(round((end-start)*1000) for end in results if not isinstance(end,BaseException))
    report = f'{len(ok)}/{COUNT} dashboard reads, 40 workers, 99,000 transactions, {elapsed:.2f}s'
    if ok:
        report += f', batch p50 {ok[len(ok)//2]}ms, p95 {ok[int(len(ok)*.95)]}ms, p99 {ok[int(len(ok)*.99)]}ms'
    print(report)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        print(report+'\n\nIsolated handler and PostgreSQL test. Includes queue time. Excludes Vercel, network, PostgREST and live provider quotas.',file=out)
    if len(ok)!=COUNT:
        raise next(e for e in results if isinstance(e,BaseException))


async def mixed(pool):
    # Half of the fixture users spent today, the other half have only earlier purchases.
    with psycopg.connect(dsn) as db:
        today = db.execute("select (now() at time zone 'Asia/Kolkata')::date::text").fetchone()[0]
        db.execute("""delete from transactions where phone::int % 2 = 0
                      and (created_at + interval '330 minutes')::date =
                          (now() at time zone 'Asia/Kolkata')::date""")
    loop = asyncio.get_running_loop()
    latencies = []

    async def call(i, action, task=None):
        start = time.perf_counter()
        result = await loop.run_in_executor(pool, submit, i, dict(action=action,task=task,value=today))
        latencies.append(time.perf_counter()-start)
        return result

    async def session(i):
        # Race two writes, then verify the dashboard view, undo and re-read.
        expected = [today] if i % 2 == 0 else []
        attempts = await asyncio.gather(call(i,'routine','no_spend'),call(i,'routine','no_spend'))
        assert all(a['state']['noSpend'] == expected for a in attempts)
        view = (await call(i,'home'))['dashboard']
        assert view['name'] == 'Fixture '+str(i) and view['routine']['noSpend'] == expected
        assert (await call(i,'routine','undo'))['state']['noSpend'] == []
        assert (await call(i,'routine','read'))['state']['noSpend'] == []

    start = time.perf_counter()
    await asyncio.gather(*(session(i) for i in range(1,COUNT+1)))
    elapsed = time.perf_counter()-start
    assert len(latencies) == 5*COUNT
    with psycopg.connect(dsn) as db:
        assert db.execute('select count(*) from viya_private.daily_checks').fetchone()[0] == 0
    p95 = sorted(latencies)[int(len(latencies)*.95)]
    report = (f'{COUNT} concurrent simulated sessions, {len(latencies)} mixed handler calls, '
              f'{elapsed:.2f}s, p95 {p95*1000:.0f}ms per call including queue, '
              '40 workers, 0 residual check-ins. Isolated runner only.')
    print(report)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        print(report,file=out)


with patch.object(_session,'_active_epoch',epoch), patch.object(auth.urllib.request,'urlopen',bridge):
    with concurrent.futures.ThreadPoolExecutor(max_workers=40,initializer=connect) as pool:
        asyncio.run(run(pool))
        asyncio.run(mixed(pool))
