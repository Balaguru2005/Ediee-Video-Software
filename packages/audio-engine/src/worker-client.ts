import type { Ops, ProcessOptions } from './process';

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { ok: (v: never) => void; fail: (e: Error) => void }>();

function call<K extends keyof Ops>(op: K, ...args: Parameters<Ops[K]>): Promise<ReturnType<Ops[K]>> {
  if (!worker) {
    worker = new Worker(new URL('./dsp.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result?: never; error?: string }>) => {
      const w = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (e.data.error !== undefined) w?.fail(new Error(e.data.error)); else w?.ok(e.data.result as never);
    };
    worker.onerror = (e) => { for (const w of waiting.values()) w.fail(new Error(e.message || 'Audio processing failed.')); waiting.clear(); worker = null; };
  }
  const id = ++seq;
  return new Promise((ok, fail) => { waiting.set(id, { ok, fail }); worker!.postMessage({ id, op, args }); });
}

/** Heavy audio work, off the UI thread. */
export const dsp = {
  process: (ch: Float32Array[], rate: number, o: ProcessOptions) => call('process', ch, rate, o) as Promise<Float32Array<ArrayBuffer>[]>,
  beats: (x: Float32Array, rate: number) => call('beats', x, rate),
  offset: (a: Float32Array, b: Float32Array, rate: number) => call('offset', a, b, rate),
};
