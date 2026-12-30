import type { AiOps } from './worker';

type DropLast<T extends unknown[]> = T extends [...infer R, infer L] ? (L extends (f: number) => void ? R : T) : T;
let worker: Worker | null = null, seq = 0;
const jobs = new Map<number, { ok(v: unknown): void; fail(e: Error): void; progress(f: number): void }>();

/** Unloads all models and stops whatever is running. */
export function stopAi(reason = 'Stopped.') {
  worker?.terminate();
  worker = null;
  for (const j of jobs.values()) j.fail(new Error(reason));
  jobs.clear();
}

/** Runs one model operation in the AI worker. Aborting frees the memory straight away. */
export function runAi<K extends keyof AiOps>(op: K, args: DropLast<Parameters<AiOps[K]>>, onProgress: (f: number) => void = () => {}, signal?: AbortSignal): Promise<Awaited<ReturnType<AiOps[K]>>> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string; progress?: number }>) => {
      const j = jobs.get(e.data.id);
      if (!j) return;
      if (e.data.progress !== undefined) return j.progress(e.data.progress);
      jobs.delete(e.data.id);
      if (e.data.error !== undefined) j.fail(new Error(e.data.error)); else j.ok(e.data.result);
    };
    worker.onerror = (e) => stopAi(e.message || 'The AI engine could not start.');
  }
  const id = ++seq, w = worker;
  return new Promise((ok, fail) => {
    const abort = () => stopAi();
    signal?.throwIfAborted();
    signal?.addEventListener('abort', abort, { once: true });
    const done = <A,>(f: (a: A) => void) => (a: A) => { signal?.removeEventListener('abort', abort); f(a); };
    jobs.set(id, { ok: done(ok as (v: unknown) => void), fail: done(fail), progress: onProgress });
    w.postMessage({ id, op, args });
  });
}
