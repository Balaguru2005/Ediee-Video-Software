import { invoke } from '@tauri-apps/api/core';
import type { ExportSink, ImportedFile, PlatformAdapter, ProjectSummary } from '@ove/shared-types';
import { summarize } from '@ove/project-engine';

const raw = (cmd: string, body: Uint8Array, headers: Record<string, string>) => invoke<void>(cmd, body, { headers });
const enc = encodeURIComponent;

/**
 * Talks to the Rust backend. Rust owns the file system: it only opens paths the
 * user picked in a system dialog or that the app created itself.
 */
export function createDesktopAdapter(): PlatformAdapter {
  return {
    kind: 'desktop',
    chooseProjectFolder: () => invoke<string | null>('choose_project_folder'),
    projects: {
      list: () => invoke<ProjectSummary[]>('project_list'),
      load: async (id) => JSON.parse(await invoke<string>('project_load', { id })),
      save: (p, thumbnail) => invoke('project_save', { summary: summarize(p, thumbnail ?? null), keepThumbnail: thumbnail === undefined, json: JSON.stringify(p) }),
      remove: (id) => invoke('project_remove', { id }),
      snapshots: async (id) => (await invoke<{ savedAt: number; json: string }[]>('project_snapshots', { id })).map((s) => ({ savedAt: s.savedAt, data: JSON.parse(s.json) })),
    },
    media: {
      pick: (accept, multiple) => invoke<ImportedFile[]>('media_pick', { extensions: accept.map((a) => a.replace(/^\./, '')), multiple }),
      async store(file, name, onProgress) {
        const locator = await invoke<string>('media_create', { name }), CHUNK = 4 * 2 ** 20;
        try {
          for (let at = 0; at < file.size; at += CHUNK) {
            await raw('media_append', new Uint8Array(await file.slice(at, at + CHUNK).arrayBuffer()), { 'x-locator': enc(locator) });
            onProgress?.(Math.min(1, (at + CHUNK) / file.size));
          }
        } catch (e) { await invoke('media_remove', { locator }).catch(() => {}); throw e; }
        return { locator, name, size: file.size, mimeType: file.type };
      },
      async open(locator) {
        const size = await invoke<number>('media_size', { locator });
        return { size, read: async (start, end) => new Uint8Array(await invoke<ArrayBuffer>('media_read', { locator, start, end: Math.min(end, size) })) };
      },
      exists: (locator) => invoke<boolean>('media_exists', { locator }),
      remove: (locator) => invoke('media_remove', { locator }),
      list: () => invoke<{ locator: string; size: number }[]>('media_list'),
    },
    async createExport(suggestedName) {
      const locator = await invoke<string | null>('export_pick', { suggestedName });
      if (!locator) return null;
      let session: string | null = null;
      const sink: ExportSink = {
        label: locator,
        // Opened on first write, so FFmpeg exports can use the same path without a conflict.
        async write(data, position) { session ??= await invoke<string>('export_open', { locator }); await raw('export_write', data, { 'x-session': session, 'x-position': String(position) }); },
        close: async () => { if (session) await invoke('export_close', { session, discard: false }); },
        abort: async () => { if (session) await invoke('export_close', { session, discard: true }); },
      };
      return { sink, locator };
    },
    settings: {
      get: async <T,>(key: string) => { const v = await invoke<string | null>('setting_get', { key }); return v === null ? undefined : (JSON.parse(v) as T); },
      set: (key, value) => invoke('setting_set', { key, value: JSON.stringify(value) }),
    },
    storage: { status: async () => null, requestPersistence: async () => true },
    native: {
      codecs: () => invoke<string[]>('ffmpeg_codecs'),
      async start({ audioWav, ...job }, locator) {
        const session = await invoke<string>('ffmpeg_begin', { job, locator, hasAudio: !!audioWav }), CHUNK = 4 * 2 ** 20;
        if (audioWav) for (let at = 0; at < audioWav.length; at += CHUNK) await raw('ffmpeg_audio', audioWav.subarray(at, at + CHUNK), { 'x-session': session });
        await invoke('ffmpeg_start', { session });
        return session;
      },
      writeFrame: (session, rgba) => raw('ffmpeg_frame', rgba, { 'x-session': session }),
      finish: (session) => invoke('ffmpeg_finish', { session }),
      cancel: (session) => invoke('ffmpeg_cancel', { session }),
      transcode: (locator) => invoke<ImportedFile>('ffmpeg_transcode', { locator }),
    },
  };
}
