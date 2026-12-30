import { ops } from './process';

self.onmessage = (e: MessageEvent<{ id: number; op: keyof typeof ops; args: unknown[] }>) => {
  const { id, op, args } = e.data;
  try {
    const result = (ops[op] as (...a: unknown[]) => unknown)(...args);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: String((err as Error)?.message ?? err) });
  }
};
