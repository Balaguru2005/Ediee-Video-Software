import { downloadSize, getModel, modelFiles, type ModelInfo } from './registry';

export const MODEL_CACHE = 'ove-models-v1';

/** True if the GPU can run the 16-bit variants. */
export async function hasFastGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<{ features: Set<string>; info?: { isFallbackAdapter?: boolean } } | null> } }).gpu, a = await gpu?.requestAdapter();
    return !!a && !a.info?.isFallbackAdapter && a.features.has('shader-f16');
  } catch { return false; }
}
export const compatibility = (i: ModelInfo): { ok: boolean; note: string } => {
  if (typeof WebAssembly === 'undefined') return { ok: false, note: 'This browser cannot run local AI.' };
  const gb = (navigator as { deviceMemory?: number }).deviceMemory;
  return gb && gb * 1024 < i.memoryMB * 2 ? { ok: true, note: 'May be slow: this device is low on memory.' } : { ok: true, note: 'Works on this device.' };
};
export async function isInstalled(id: string): Promise<boolean> {
  if (!(await caches.has(MODEL_CACHE))) return false;
  const c = await caches.open(MODEL_CACHE);
  for (const f of modelFiles(getModel(id))) if (!(await c.match(f.url))) return false;
  return true;
}

/** The only code in the app that contacts a server, and only when the user presses Download. */
export async function downloadModel(id: string, onProgress: (f: number) => void, signal: AbortSignal): Promise<void> {
  const info = getModel(id), c = await caches.open(MODEL_CACHE), total = downloadSize(info);
  let base = 0;
  for (const f of modelFiles(info)) {
    if (!(await c.match(f.url))) {
      const r = await fetch(f.url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch((e) => { if (signal.aborted) throw e; throw new Error('The model could not be downloaded. Check your connection and try again.'); });
      if (!r.ok || !r.body) throw new Error(`The model server answered with error ${r.status}. Try again later.`);
      const data = new Uint8Array(f.size), rd = r.body.getReader();
      let n = 0;
      for (let q = await rd.read(); !q.done; q = await rd.read()) { if (n + q.value.length > f.size) throw new Error('The downloaded model is not the expected file, so it was discarded.'); data.set(q.value, n); n += q.value.length; onProgress((base + n) / total); }
      const hash = f.sha256 && [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (n !== f.size || (f.sha256 && hash !== f.sha256)) throw new Error('The downloaded model is not the expected file, so it was discarded.');
      await c.put(f.url, new Response(data, { headers: { 'content-length': String(f.size), 'content-type': f.path.endsWith('.json') ? 'application/json' : 'application/octet-stream' } }));
    }
    base += f.size;
    onProgress(base / total);
  }
}
export async function deleteModel(id: string): Promise<void> {
  const c = await caches.open(MODEL_CACHE);
  for (const f of modelFiles(getModel(id))) await c.delete(f.url);
}
