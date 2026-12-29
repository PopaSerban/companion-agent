import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { HttpError } from '../src/http/errors.ts';
import { createLogger } from '../src/http/logging.ts';
import type { Job, JobStore } from '../src/jobs/jobStore.ts';
import { Worker, type Handler } from '../src/jobs/worker.ts';

class MemoryJobs implements JobStore {
  ended: Record<string, unknown> = {};
  progress: object[] = [];
  owned = true;
  saveErrors = 0;
  keptDays = 0;
  private readonly waiting: string[];

  constructor(...waiting: string[]) {
    this.waiting = waiting;
  }
  async claim(): Promise<Job | null> {
    const id = this.waiting.shift();
    return id ? { id, owner_id: 'ana', kind: 'image', request: {}, credits_reserved: 5, attempts: 1 } : null;
  }
  async deleteFinishedBefore(date: Date) {
    this.keptDays = Math.round((Date.now() - date.getTime()) / 86_400_000);
  }
  async saveProgress(_job: Job, progress: object) {
    await sleep(5);
    this.progress.push(progress);
  }
  async renew() {
    return this.owned;
  }
  async succeed(job: Job, _result: object, creditsUsed: number) {
    if (this.saveErrors-- > 0) throw new Error('network');
    this.ended[job.id] = creditsUsed;
    return true;
  }
  async fail(job: Job, message: string) {
    this.ended[job.id] = message;
    return true;
  }
}

function startWorker(store: JobStore, handler: Handler) {
  const worker = new Worker(store, { image: handler }, createLogger('silent'), { concurrency: 1, leaseSeconds: 0.03, idleMs: 1 });
  worker.start();
  return worker;
}

test('one failed job does not stop the next, and internal errors stay private', async () => {
  const store = new MemoryJobs('private', 'public', 'good');
  const worker = startWorker(store, async ({ id }) => {
    if (id === 'private') throw new Error('secret address');
    if (id === 'public') throw new HttpError(400, 'too_big', 'The picture is too big.');
    return { result: {}, creditsUsed: 3 };
  });
  await sleep(50);
  await worker.stop();
  assert.doesNotMatch(String(store.ended.private), /secret/);
  assert.equal(store.ended.public, 'The picture is too big.');
  assert.equal(store.ended.good, 3);
});

test('stopping waits for the running job, and saving it is tried again', async () => {
  const store = new MemoryJobs('slow', 'never');
  store.saveErrors = 2;
  const worker = startWorker(store, async () => {
    await sleep(40);
    return { result: {}, creditsUsed: 1 };
  });
  await sleep(10);
  await worker.stop();
  assert.deepEqual(store.ended, { slow: 1 });
  assert.equal(store.keptDays, 30, 'older jobs are deleted');
});

test('progress is saved one at a time, and only the newest report waits', async () => {
  const store = new MemoryJobs('steps');
  const worker = startWorker(store, async (_job, _signal, report) => {
    for (const done of [1, 2, 3]) report({ done });
    await sleep(20);
    return { result: {}, creditsUsed: 1 };
  });
  await sleep(10);
  await worker.stop();
  assert.deepEqual(store.progress, [{ done: 1 }, { done: 3 }]);
});

test('a job that another server took over is left alone', async () => {
  const store = new MemoryJobs('taken');
  store.owned = false;
  const worker = startWorker(store, async (_job, signal) => {
    await sleep(1_000, undefined, { signal });
    return { result: {}, creditsUsed: 1 };
  });
  await sleep(60);
  await worker.stop();
  assert.deepEqual(store.ended, {});
});
