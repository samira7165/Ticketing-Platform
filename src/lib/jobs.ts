import { databaseScope } from './mysql';

// Tiny in-process background queue: jobs run one at a time, after the HTTP response has gone out.
// Good enough for one server; with several servers or heavy uploads move this to a real queue
// (BullMQ/Redis or the NestJS backend's queue). Each job records its own status on the item it works on,
// so a crash or restart leaves a visible "processing" item the admin can retry.

type Job = { label: string; run: () => Promise<void> };
const g = globalThis as unknown as { __gpCholoJobs?: { queue: Job[]; running: boolean; recent: { label: string; ok: boolean; error?: string; at: number }[] } };
const state = (g.__gpCholoJobs ??= { queue: [], running: false, recent: [] });

export function enqueue(label: string, run: () => Promise<void>) {
  const scope = databaseScope();
  if (scope) {
    scope.afterCommit.push(() => enqueue(label, run));
    return;
  }
  state.queue.push({ label, run });
  if (!state.running) void drain();
}

async function drain() {
  state.running = true;
  while (state.queue.length) {
    const job = state.queue.shift()!;
    try {
      await job.run();
      state.recent.unshift({ label: job.label, ok: true, at: Date.now() });
    } catch (e) {
      console.error(`[jobs] ${job.label} failed:`, (e as Error).message);
      state.recent.unshift({ label: job.label, ok: false, error: (e as Error).message, at: Date.now() });
    }
    state.recent.length = Math.min(state.recent.length, 50);
  }
  state.running = false;
}

export const queueStatus = () => ({ waiting: state.queue.length, running: state.running, recent: state.recent.slice(0, 10) });
