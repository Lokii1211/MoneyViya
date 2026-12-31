"""Load the real Viya HTTP handler and PostgREST against the prior CI fixture only."""
import asyncio
import concurrent.futures
import http.server
import json
import os
from pathlib import Path
import secrets
import sys
import threading
import time
import urllib.request
import uuid

import psycopg

if os.getenv('RUNNER_ENVIRONMENT') != 'github-hosted' or os.getenv('GITHUB_ACTIONS') != 'true':
    raise SystemExit("Only runs with the disposable CI database")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'frontend/api'))
HOST = '127.0.0.1'
REST = 'http://127.0.0.1:3187'
DSN = 'postgresql://postgres:isolated-fixture@127.0.0.1:5432/viya_fixture'
os.environ.update(AUTH_SECRET=secrets.token_hex(32), VIYA_DB_URL=REST,
                  VIYA_PUBLISHABLE_KEY='fixture', VIYA_SERVER_TOKEN='fixture')
import _session
from auth import index as auth


class LocalGateway(urllib.request.BaseHandler):
    # Strip the Supabase gateway prefix. All HTTP requests use the real loopback server.
    def http_request(self, req):
        if not req.full_url.startswith(REST + '/rest/v1/'):
            raise ValueError("Unexpected HTTP destination")
        req.full_url = req.full_url.replace('/rest/v1/', '/', 1)
        return req


urllib.request.install_opener(urllib.request.build_opener(urllib.request.ProxyHandler({}), LocalGateway()))


class QuietHandler(auth.handler):
    def log_message(self, *args):
        pass


class LocalServer(http.server.HTTPServer):
    request_queue_size = 2048

    def process_request(self, request, client_address):
        self.pool.submit(self.serve_one, request, client_address)

    def serve_one(self, request, client_address):
        try:
            self.finish_request(request, client_address)
        finally:
            self.shutdown_request(request)


async def run(port):
    timings = []
    async def post(token, payload):
        started = time.perf_counter()
        reader, writer = await asyncio.open_connection(HOST, port)
        data = json.dumps(payload).encode()
        headers = ('POST /api/auth HTTP/1.0\r\nHost: localhost\r\nAuthorization: Bearer ' + token +
                   '\r\nContent-Type: application/json\r\nContent-Length: ' + str(len(data)) + '\r\n\r\n')
        try:
            writer.write(headers.encode() + data)
            await writer.drain()
            head = await reader.readuntil(b'\r\n\r\n')
            result = json.loads(await reader.read())
            if head.split()[1] != b'200' or result.get('ok') is not True:
                raise RuntimeError(head.splitlines()[0].decode() + ' ' + str(result.get('error')))
            timings.append((time.perf_counter() - started)*1000)
            return result
        finally:
            writer.close()
            await writer.wait_closed()

    async def journey(i):
        token = _session._generate_token(str(i).zfill(10), 'test-'+str(i))
        payload = dict(action='data',table='transactions',op='POST',requestId=str(uuid.uuid4()),
                       data=dict(type='expense',amount=12.35,description='Bus',category='Transport'))
        first = await post(token,payload)
        retry = await post(token,payload)
        assert first['rows'][0]['id'] == retry['rows'][0]['id']
        view = (await post(token,dict(action='home')))['dashboard']
        assert view['name']=='Fixture '+str(i)
        assert view['recent_transactions'][0]['id'] == first['rows'][0]['id']
        assert view['recent_transactions'][0]['amount']==12.35

    # Disjoint, fresh accounts for each stage. No retries on failed journeys.
    for start, size in [(1,50),(51,1050)]:
        timings.clear()
        t = time.perf_counter()
        results = await asyncio.gather(*(journey(i) for i in range(start,start+size)),return_exceptions=True)
        failures = [r for r in results if isinstance(r,BaseException)]
        if failures:
            print('Failed journeys',len(failures))
            raise failures[0]
        elapsed = time.perf_counter()-t
        assert len(timings) == 3*size
        timings.sort()
        report = (f'{size} concurrent simulated journeys, {len(timings)} successful HTTP responses, '
                  f'{elapsed:.2f}s, p95 {timings[int(.95*len(timings))]:.0f}ms per request including queue')
        print(report)
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
            print(report+'\n',file=out)


with LocalServer((HOST,0),QuietHandler) as server, concurrent.futures.ThreadPoolExecutor(max_workers=40) as pool:
    server.pool=pool
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        asyncio.run(asyncio.wait_for(run(server.server_port),timeout=150))
    finally:
        server.shutdown()
with psycopg.connect(DSN) as db:
    row=db.execute("""select count(*),count(distinct phone),sum(amount) from transactions
                      where dedup_hash is not null""").fetchone()
    assert row==(1100,1100,13585),row
print('1,100 unique purchases, 1,100 retries, 0 duplicates, exact total INR 13,585.')
