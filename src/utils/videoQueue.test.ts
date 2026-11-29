import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DAILY_VIDEO_QUOTA,
  MAX_CONCURRENT_VIDEO_JOBS,
  VideoJobQueueManager,
} from './videoQueue.ts';

function deferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('VideoJobQueueManager (Multi-User Concurrency & Quota)', () => {
  it('runs up to 2 jobs concurrently across users and queues the 3rd request', async () => {
    const gates: Record<string, ReturnType<typeof deferred<void>>> = {};
    const startedOrder: string[] = [];

    const queue = new VideoJobQueueManager({
      maxConcurrent: MAX_CONCURRENT_VIDEO_JOBS,
      executor: async (job) => {
        startedOrder.push(job.userId);
        const gate = deferred<void>();
        gates[job.id] = gate;
        await gate.promise;
        return {
          title: `Video for ${job.topic}`,
          summary: 'Summary',
          scenes: [{ sceneNumber: 1, heading: 'Intro', narration: 'Hello' }],
          audioClips: [],
        };
      },
    });

    const r1 = queue.enqueueJob({
      userId: 'user_a',
      topic: 'Rocket Propulsion',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });
    const r2 = queue.enqueueJob({
      userId: 'user_b',
      topic: 'Laws of Motion',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });
    const r3 = queue.enqueueJob({
      userId: 'user_c',
      topic: 'Wave Optics',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });

    // Wait a microtask so executors enter
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(r1.accepted, true);
    assert.equal(r2.accepted, true);
    assert.equal(r3.accepted, true);

    const snap = queue.getGlobalQueueSnapshot();
    assert.equal(snap.activeCount, 2);
    assert.equal(snap.queuedCount, 1);
    assert.deepEqual(startedOrder, ['user_a', 'user_b']);

    assert.equal(queue.getJob(r1.job!.id)?.status, 'processing');
    assert.equal(queue.getJob(r2.job!.id)?.status, 'processing');
    assert.equal(queue.getJob(r3.job!.id)?.status, 'queued');
    assert.equal(queue.getJob(r3.job!.id)?.queuePosition, 1);

    // Finish job 1 -> job 3 starts immediately
    gates[r1.job!.id].resolve();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(queue.getJob(r1.job!.id)?.status, 'completed');
    assert.equal(queue.getJob(r3.job!.id)?.status, 'processing');
    assert.equal(queue.getGlobalQueueSnapshot().activeCount, 2);
    assert.equal(queue.getGlobalQueueSnapshot().queuedCount, 0);

    // Finish remaining jobs
    gates[r2.job!.id].resolve();
    gates[r3.job!.id].resolve();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(queue.getGlobalQueueSnapshot().activeCount, 0);
  });

  it('enforces configurable daily per-user video quota (6-8+) and allows retry on failures', async () => {
    let shouldFailFirst = true;
    const queue = new VideoJobQueueManager({
      dailyLimit: 2,
      executor: async (job) => {
        if (shouldFailFirst) {
          throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
        }
        return {
          title: job.topic,
          summary: 'OK',
          scenes: [],
          audioClips: [],
        };
      },
    });

    assert.equal(DEFAULT_DAILY_VIDEO_QUOTA >= 6 && DEFAULT_DAILY_VIDEO_QUOTA <= 8, true);

    const first = queue.enqueueJob({
      userId: 'u1',
      topic: 'Topic 1',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });

    await new Promise((r) => setTimeout(r, 1900));
    const failedJob = queue.getJob(first.job!.id);
    assert.equal(failedJob?.status, 'failed');
    assert.equal(failedJob?.rateLimited, true);
    assert.equal(failedJob?.retryable, true);

    // Retry succeeds cleanly once transient error clears
    shouldFailFirst = false;
    const retried = queue.retryJob(first.job!.id, 'u1');
    assert.equal(retried.accepted, true);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(queue.getJob(first.job!.id)?.status, 'completed');

    // Enqueue 2nd job (uses 2/2 daily quota), 3rd blocked until admin raises quota
    const second = queue.enqueueJob({
      userId: 'u1',
      topic: 'Topic 2',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });
    assert.equal(second.accepted, true);
    await new Promise((r) => setTimeout(r, 20));

    const thirdBlocked = queue.enqueueJob({
      userId: 'u1',
      topic: 'Topic 3',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });
    assert.equal(thirdBlocked.accepted, false);

    // Admin increases daily limit to 7
    queue.setDailyLimit(7);
    const thirdAfterAdminRaise = queue.enqueueJob({
      userId: 'u1',
      topic: 'Topic 3',
      language: 'en',
      length: 'short',
      voice: 'Kore',
      quality: '720p',
    });
    assert.equal(thirdAfterAdminRaise.accepted, true);
    await new Promise((r) => setTimeout(r, 20));
  });
});
