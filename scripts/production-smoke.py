#!/usr/bin/env python3
"""Bounded production smoke: public homepage and health only, never auth/data mutations."""
import argparse, concurrent.futures, json, math, subprocess, time

BASE = 'https://www.5fromthespot.com'
PATHS = ('/', '/api/health')

def probe(path):
    start = time.monotonic()
    try:
        r = subprocess.run(['curl', '-sS', '--max-time', '12', '--proto', '=https',
                            '-w', '\n%{http_code}', BASE + path], capture_output=True, timeout=14)
        body, _, code = r.stdout.rpartition(b'\n')
        status = int(code or '0')
        ok = r.returncode == 0 and status == 200
        if path == '/api/health' and ok:
            obj = json.loads(body)
            ok = obj.get('status') == 'ok' and obj.get('storage') == 'ok'
        return {'path': path, 'ms': round((time.monotonic()-start)*1000), 'status': status, 'ok': ok}
    except (ValueError, OSError, subprocess.TimeoutExpired):
        return {'path': path, 'ms': round((time.monotonic()-start)*1000), 'status': 0, 'ok': False}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--rounds', type=int, default=6, choices=range(1,13), metavar='1-12')
    p.add_argument('--run', action='store_true', help='Explicitly authorize requests to the public production domain')
    args = p.parse_args()
    if not args.run:
        p.error('Use --run to authorize this bounded public production smoke test.')
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for _ in range(args.rounds):
            batch = list(pool.map(probe, PATHS))
            results.extend(batch)
            if not all(item['ok'] for item in batch):
                break
            time.sleep(1)
    for path in PATHS:
        items = [x for x in results if x['path'] == path]
        times = sorted(x['ms'] for x in items)
        q = lambda fraction: times[max(0, math.ceil(len(times)*fraction)-1)]
        print(json.dumps({'path':path, 'requests':len(items), 'successes':sum(x['ok'] for x in items),
                          'p50_ms':q(.5), 'p95_ms':q(.95), 'max_ms':max(times), 'statuses':sorted(set(x['status'] for x in items))}))
    return 0 if len(results) == 2*args.rounds and all(x['ok'] for x in results) else 1

if __name__ == '__main__':
    raise SystemExit(main())
