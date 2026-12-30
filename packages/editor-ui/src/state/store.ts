import { create } from 'zustand';
import { commit, createHistory, endMerge, redo, undo, type History, type SaveStatus } from '@ove/project-engine';
import { projectDuration, type Clip, type Project } from '@ove/shared-types';
import { stayAwake } from '../ui/device';

export type LeftTab = 'media' | 'effects' | 'filters' | 'stickers' | 'transitions' | 'text' | 'audio' | 'ai';
export interface Task { id: string; label: string; progress: number | null; cancel: (() => void) | null }
export interface Toast { id: string; kind: 'info' | 'error'; text: string }

export interface EditorState {
  history: History<Project> | null;
  selection: string[];
  playhead: number;
  playing: boolean;
  pxPerFrame: number;
  snapping: boolean;
  ripple: boolean;
  leftTab: LeftTab;
  previewScale: number;
  useProxies: boolean;
  volume: number;
  save: SaveStatus;
  tasks: Task[];
  toasts: Toast[];
  clipboard: { clip: Clip; trackId: string }[];
  /** Ids of media whose file cannot be found. */
  missing: string[];
  exportOpen: boolean;
}
export const initialState: EditorState = {
  history: null, selection: [], playhead: 0, playing: false, pxPerFrame: 4, snapping: true, ripple: false, leftTab: 'media', previewScale: 0.5,
  useProxies: true, volume: 1, save: 'saved', tasks: [], toasts: [], clipboard: [], missing: [], exportOpen: false,
};
export const useEditor = create<EditorState>(() => initialState);
const { getState: get, setState: set } = useEditor;
export { get as getEditor, set as setEditor };

export const project = (): Project => {
  const h = get().history;
  if (!h) throw new Error('No project is open.');
  return h.present;
};
export const useProject = <T,>(sel: (p: Project) => T): T => useEditor((s) => sel(s.history!.present));

/** Applies an edit as one undo step. Same `mergeKey` in a row collapses into one step. */
export function edit(label: string, fn: (p: Project) => Project, mergeKey: string | null = null) {
  const h = get().history;
  if (!h) return;
  const next = fn(h.present);
  if (next !== h.present) apply(commit(h, { ...next, modifiedAt: Date.now() }, label, mergeKey));
}
function apply(history: History<Project>) {
  const ids = new Set(history.present.tracks.flatMap((t) => t.clips.map((c) => c.id))), sel = get().selection;
  set({ history, ...(sel.some((i) => !ids.has(i)) ? { selection: sel.filter((i) => ids.has(i)) } : {}) });
}
export const finishGesture = () => { const h = get().history; if (h) set({ history: endMerge(h) }); };
export const undoEdit = () => { const h = get().history; if (h) apply(undo(h)); };
export const redoEdit = () => { const h = get().history; if (h) apply(redo(h)); };
export const loadProject = (p: Project | null) => set({ ...initialState, previewScale: get().previewScale, volume: get().volume, useProxies: get().useProxies, history: p && createHistory(p) });
export const select = (ids: string[]) => set({ selection: ids });
export const duration = () => projectDuration(project().tracks);

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = crypto.randomUUID();
  set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
  setTimeout(() => dismissToast(id), kind === 'error' ? 12000 : 4000);
}
export const dismissToast = (id: string) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Runs background work with progress, cancellation and error reporting. */
export async function runTask<T>(label: string, fn: (report: (f: number) => void, signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
  const id = crypto.randomUUID(), ac = new AbortController(), rest = stayAwake();
  set((s) => ({ tasks: [...s.tasks, { id, label, progress: null, cancel: () => ac.abort() }] }));
  let last = 0;
  try {
    return await fn((f) => {
      const now = performance.now();
      if (now - last < 100) return;
      last = now;
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, progress: f } : t)) }));
    }, ac.signal);
  } catch (e) {
    if (!ac.signal.aborted) { console.error(e); toast(`${label}: ${errorText(e)}`, 'error'); }
    return undefined;
  } finally {
    rest();
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
  }
}
