/** Undo history as immutable snapshots; unchanged subtrees are shared, so entries are cheap. */
export interface History<T> {
  past: { state: T; label: string }[];
  present: T;
  future: { state: T; label: string }[];
  /** Consecutive commits with the same key (e.g. one slider drag) collapse into one undo step. */
  mergeKey: string | null;
}
export const HISTORY_LIMIT = 200;

export const createHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], mergeKey: null });

export function commit<T>(h: History<T>, next: T, label: string, mergeKey: string | null = null): History<T> {
  if (Object.is(next, h.present)) return h;
  if (mergeKey !== null && mergeKey === h.mergeKey && h.past.length > 0)
    return { ...h, present: next, future: [] };
  return { past: [...h.past, { state: h.present, label }].slice(-HISTORY_LIMIT), present: next, future: [], mergeKey };
}

export function undo<T>(h: History<T>): History<T> {
  const last = h.past.at(-1);
  if (!last) return h;
  return { past: h.past.slice(0, -1), present: last.state, future: [{ state: h.present, label: last.label }, ...h.future], mergeKey: null };
}

export function redo<T>(h: History<T>): History<T> {
  const [next, ...rest] = h.future;
  if (!next) return h;
  return { past: [...h.past, { state: h.present, label: next.label }], present: next.state, future: rest, mergeKey: null };
}

export const endMerge = <T>(h: History<T>): History<T> => (h.mergeKey === null ? h : { ...h, mergeKey: null });
