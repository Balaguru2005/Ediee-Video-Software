import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ExportSink, ImportedFile, PlatformAdapter, Project, ProjectSummary } from '@ove/shared-types';
import { summarize } from '@ove/project-engine';
import { blobSource } from '@ove/media-engine';

interface Schema extends DBSchema {
  projects: { key: string; value: { summary: ProjectSummary; data: Project } };
  snapshots: { key: number; value: { projectId: string; savedAt: number; data: Project }; indexes: { project: string } };
  settings: { key: string; value: unknown };
}
const SNAPSHOT_EVERY = 60_000, SNAPSHOT_KEEP = 10;

/** Projects in IndexedDB, media in the origin private file system. Nothing leaves the browser. */
export function createWebAdapter(): PlatformAdapter {
  let dbp: Promise<IDBPDatabase<Schema>> | null = null;
  const db = () => (dbp ??= openDB<Schema>('open-video-editor', 1, {
    upgrade(d) {
      d.createObjectStore('projects');
      d.createObjectStore('snapshots', { autoIncrement: true }).createIndex('project', 'projectId');
      d.createObjectStore('settings');
    },
  }));
  const dir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('media', { create: true });
  const key = (l: string) => {
    const m = /^opfs:([\w-]+(?:\.\w{1,10})?)$/.exec(l);
    if (!m) throw new Error('This media is not stored in this browser.');
    return m[1]!;
  };
  const store = async (file: Blob, name: string, onProgress?: (f: number) => void): Promise<ImportedFile> => {
    const { quota = Infinity, usage = 0 } = await navigator.storage.estimate();
    if (file.size > quota - usage) throw new Error(`Not enough browser storage for "${name}". Remove unused media or free up disk space.`);
    const ext = /\.(\w{1,10})$/.exec(name)?.[1]?.toLowerCase(), id = crypto.randomUUID() + (ext ? `.${ext}` : ''), d = await dir();
    const w = await (await d.getFileHandle(id, { create: true })).createWritable();
    try {
      let done = 0;
      await file.stream().pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(c, ctl) { done += c.length; onProgress?.(done / file.size); ctl.enqueue(c); } })).pipeTo(w as WritableStream<Uint8Array>);
    } catch (e) {
      await d.removeEntry(id).catch(() => {});
      throw e instanceof DOMException && e.name === 'QuotaExceededError' ? new Error(`Browser storage is full, so "${name}" was not imported.`) : e;
    }
    return { locator: `opfs:${id}`, name, size: file.size, mimeType: file.type };
  };

  return {
    kind: 'web',
    native: null,
    chooseProjectFolder: null,
    projects: {
      async list() { return (await (await db()).getAll('projects')).map((p) => p.summary).sort((a, b) => b.modifiedAt - a.modifiedAt); },
      async load(id) { return (await (await db()).get('projects', id))?.data; },
      async save(project, thumbnail) {
        const tx = (await db()).transaction(['projects', 'snapshots'], 'readwrite'), ps = tx.objectStore('projects'), ss = tx.objectStore('snapshots');
        const old = await ps.get(project.id);
        await ps.put({ summary: summarize(project, thumbnail === undefined ? (old?.summary.thumbnail ?? null) : thumbnail), data: project }, project.id);
        const keys = await ss.index('project').getAllKeys(project.id), last = keys.length ? await ss.get(keys.at(-1)!) : undefined;
        if (old && (!last || project.modifiedAt - last.savedAt > SNAPSHOT_EVERY)) {
          await ss.add({ projectId: project.id, savedAt: old.data.modifiedAt, data: old.data });
          for (const k of keys.slice(0, Math.max(0, keys.length + 1 - SNAPSHOT_KEEP))) await ss.delete(k);
        }
        await tx.done;
      },
      async remove(id) {
        const tx = (await db()).transaction(['projects', 'snapshots'], 'readwrite');
        await tx.objectStore('projects').delete(id);
        for (const k of await tx.objectStore('snapshots').index('project').getAllKeys(id)) await tx.objectStore('snapshots').delete(k);
        await tx.done;
      },
      async snapshots(id) { return (await (await db()).getAllFromIndex('snapshots', 'project', id)).reverse().map(({ savedAt, data }) => ({ savedAt, data })); },
    },
    media: {
      async pick(accept, multiple) {
        const input = Object.assign(document.createElement('input'), { type: 'file', multiple, accept: accept.join(',') });
        const files = await new Promise<File[]>((res) => { input.onchange = () => res([...(input.files ?? [])]); input.oncancel = () => res([]); input.click(); });
        const out: ImportedFile[] = [];
        for (const f of files) out.push(await store(f, f.name));
        return out;
      },
      store,
      async open(l) { return blobSource(await (await (await dir()).getFileHandle(key(l))).getFile()); },
      async exists(l) { try { await (await dir()).getFileHandle(key(l)); return true; } catch { return false; } },
      async remove(l) { await (await dir()).removeEntry(key(l)).catch(() => {}); },
      async list() {
        const out: { locator: string; size: number }[] = [];
        for await (const h of (await dir()).values()) if (h.kind === 'file') out.push({ locator: `opfs:${h.name}`, size: (await (h as FileSystemFileHandle).getFile()).size });
        return out;
      },
    },
    async createExport(name, mimeType) {
      const picker = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
      if (picker) {
        try {
          const ext = name.slice(name.lastIndexOf('.')), h = await picker({ suggestedName: name, types: [{ accept: { [mimeType]: [ext] } }] });
          return { sink: await handleSink(h, async () => {}), locator: h.name };
        } catch (e) {
          if ((e as DOMException).name === 'AbortError') return null;
          throw e;
        }
      }
      // No save dialog: write to private storage, then hand over a normal download.
      const root = await navigator.storage.getDirectory(), tmp = `export-${crypto.randomUUID()}`, h = await root.getFileHandle(tmp, { create: true });
      return {
        locator: name,
        sink: await handleSink(h, async () => {
          const url = URL.createObjectURL(await h.getFile());
          Object.assign(document.createElement('a'), { href: url, download: name }).click();
          setTimeout(() => { URL.revokeObjectURL(url); void root.removeEntry(tmp).catch(() => {}); }, 10 * 60_000);
        }),
      };
    },
    settings: {
      async get<T>(k: string) { return (await (await db()).get('settings', k)) as T | undefined; },
      async set(k, v) { await (await db()).put('settings', v, k); },
    },
    storage: {
      async status() { const e = await navigator.storage.estimate(); return { usedBytes: e.usage ?? 0, quotaBytes: e.quota ?? 0, persistent: await navigator.storage.persisted() }; },
      requestPersistence: () => navigator.storage.persist(),
    },
  };
}

async function handleSink(h: FileSystemFileHandle, done: () => Promise<void>): Promise<ExportSink> {
  const w = await h.createWritable();
  return {
    label: h.name,
    write: (data, position) => w.write({ type: 'write', data: data as Uint8Array<ArrayBuffer>, position }),
    close: async () => { await w.close(); await done(); },
    abort: () => w.abort(),
  };
}
