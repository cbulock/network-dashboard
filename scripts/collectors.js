import { spawn } from 'node:child_process';
import { statSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const minute = 60_000;
const jobs = [
  { name: 'uptime-kuma', interval: minute, offset: 0 },
  { name: 'unifi', interval: 5 * minute, offset: 10_000 },
  { name: 'ha', interval: 15 * minute, offset: 25_000 },
];

const marker = name => `/tmp/collector-${name}.ok`;
function healthy({ name, interval }) {
  const last = statSync(marker(name), { throwIfNoEntry: false });
  return last && Date.now() - last.mtimeMs < 2 * interval + minute;
}

function collect({ name, interval }, signal) {
  const script = fileURLToPath(new URL(`fetch-${name}.js`, import.meta.url));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {
      stdio: ['ignore', 'inherit', 'inherit'], signal, timeout: interval,
    });
    child.once('error', reject);
    child.once('close', (code, reason) => {
      if (code === 0) resolve();
      else reject(new Error(`exit ${reason || code}`));
    });
  });
}

// One loop per source. Wait for the process to exit and skip missed ticks.
export async function schedule(job, signal, run = collect, onSuccess = name => writeFileSync(marker(name), '')) {
  let next = Date.now() + job.offset;
  while (!signal.aborted) {
    try {
      await delay(Math.max(0, next - Date.now()), undefined, { signal });
      await run(job, signal);
      onSuccess(job.name);
    } catch (error) {
      if (signal.aborted) return;
      console.error(`${job.name} collection failed: ${error.message}`);
    }
    do { next += job.interval; } while (next <= Date.now());
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--health')) {
    process.exitCode = jobs.every(healthy) ? 0 : 1;
  } else {
    const stop = new AbortController();
    for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => stop.abort());
    await Promise.all(jobs.map(job => schedule(job, stop.signal)));
  }
}
