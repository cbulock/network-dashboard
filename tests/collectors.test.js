import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { schedule } from '../scripts/collectors.js';

test('a slow import cannot overlap its next tick and a failure can recover', async t => {
  const controller = new AbortController();
  const log = t.mock.method(console, 'error', () => {});
  const completed = [];
  let active = 0, peak = 0, attempts = 0;
  await schedule({ name: 'test', interval: 5, offset: 0 }, controller.signal, async () => {
    peak = Math.max(peak, ++active);
    await delay(15);
    active--;
    if (++attempts === 1) throw new Error('upstream unavailable');
  }, name => {
    completed.push(name);
    controller.abort();
  });
  assert.equal(peak, 1);
  assert.equal(attempts, 2);
  assert.deepEqual(completed, ['test']);
  assert.match(log.mock.calls[0].arguments[0], /test collection failed/);
});

test('shutdown cancels a pending collector without marking it successful', async () => {
  const controller = new AbortController();
  const pending = schedule({ name: 'test', interval: 100, offset: 1000 },
    controller.signal, assert.fail, assert.fail);
  controller.abort();
  await pending;
});
