import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIdleWatcher, IDLE_LIMIT_MS } from '../../public/js/idle.js';

test('belum lewat batas: tidak logout', () => {
  let t = 0, fired = 0;
  const w = createIdleWatcher({ now: () => t, onIdle: () => fired++ });
  t = IDLE_LIMIT_MS - 1;
  assert.equal(w.check(), false);
  assert.equal(fired, 0);
});

test('lewat batas: logout tepat sekali', () => {
  let t = 0, fired = 0;
  const w = createIdleWatcher({ now: () => t, onIdle: () => fired++ });
  t = IDLE_LIMIT_MS;
  w.check(); w.check(); w.check();
  assert.equal(fired, 1);
});

test('aktivitas menunda batas', () => {
  let t = 0, fired = 0;
  const w = createIdleWatcher({ now: () => t, onIdle: () => fired++ });
  t = IDLE_LIMIT_MS - 1000; w.touch();
  t = IDLE_LIMIT_MS + 5000; w.check();
  assert.equal(fired, 0);
  t = IDLE_LIMIT_MS - 1000 + IDLE_LIMIT_MS; w.check();
  assert.equal(fired, 1);
});

test('reset memulai ulang hitungan setelah login lagi', () => {
  let t = 0, fired = 0;
  const w = createIdleWatcher({ now: () => t, onIdle: () => fired++ });
  t = IDLE_LIMIT_MS; w.check();
  w.reset();
  t += 1000; assert.equal(w.check(), false);
  t += IDLE_LIMIT_MS; w.check();
  assert.equal(fired, 2);
});
