// A small load check against a running app: public pages and the health probe under concurrency.
// It fails when responses are wrong or the 95th percentile is far above what a small server needs.
import assert from 'node:assert/strict';

const base = process.env.FINMD_URL ?? 'http://localhost:3000';
const budgetMs = Number(process.env.FINMD_P95_MS ?? 1500);
const paths = [
  '/api/health',
  '/ru/auth/sign-in',
  '/en/auth/sign-in',
  '/ro/auth/sign-in',
  '/robots.txt',
];
const total = 400;
const parallel = 20;
const times = [];
let next = 0;

async function worker() {
  while (next < total) {
    const path = paths[next++ % paths.length];
    const start = performance.now();
    const response = await fetch(base + path);
    await response.arrayBuffer();
    times.push(performance.now() - start);
    assert.equal(response.status, 200, path);
  }
}
const started = performance.now();
await Promise.all(Array.from({ length: parallel }, worker));
const seconds = (performance.now() - started) / 1000;
times.sort((a, b) => a - b);
const at = (share) =>
  Math.round(times[Math.min(times.length - 1, Math.floor(times.length * share))]);
console.log(
  `requests ${times.length}, ${(times.length / seconds).toFixed(0)}/s, p50 ${at(0.5)} ms, p95 ${at(0.95)} ms, max ${at(1)} ms`,
);
assert.ok(at(0.95) <= budgetMs, `p95 ${at(0.95)} ms is over the ${budgetMs} ms budget`);
console.log('load smoke: PASS');
