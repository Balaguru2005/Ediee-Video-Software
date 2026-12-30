import type { Project } from './schema';

/** Random-access bytes. The only way engines read user media. */
export interface ByteSource {
  readonly size: number;
  read(start: number, end: number): Promise<Uint8Array>;
}

export interface ProjectSummary {
  id: string;
  name: string;
  modifiedAt: number;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  thumbnail: string | null;
}

export interface ImportedFile {
  locator: string;
  name: string;
  size: number;
  mimeType: string;
}

/** Random-access writer: muxers seek back to patch headers. */
export interface ExportSink {
  write(data: Uint8Array, position: number): Promise<void>;
  close(): Promise<void>;
  /** Discards partial output. */
  abort(): Promise<void>;
  readonly label: string;
}

export interface NativeEncodeJob {
  width: number;
  height: number;
  fps: { num: number; den: number };
  codec: string;
  container: string;
  bitrate: number;
  audioWav: Uint8Array | null;
}

export interface NativeEncoder {
  codecs(): Promise<string[]>;
  start(job: NativeEncodeJob, outputLocator: string): Promise<string>;
  writeFrame(session: string, rgba: Uint8Array): Promise<void>;
  finish(session: string): Promise<void>;
  cancel(session: string): Promise<void>;
  /** Converts media the webview cannot decode. Returns the locator of an editable copy. */
  transcode(locator: string): Promise<ImportedFile>;
}

export interface StorageStatus {
  usedBytes: number;
  quotaBytes: number;
  /** False when the browser may evict our data under storage pressure. */
  persistent: boolean;
}

export interface PlatformAdapter {
  readonly kind: 'web' | 'desktop';
  projects: {
    list(): Promise<ProjectSummary[]>;
    load(id: string): Promise<unknown>;
    save(project: Project, thumbnail?: string | null): Promise<void>;
    remove(id: string): Promise<void>;
    /** Older autosaves, newest first, for recovery. */
    snapshots(id: string): Promise<{ savedAt: number; data: unknown }[]>;
  };
  media: {
    /** Opens the system picker. */
    pick(accept: string[], multiple: boolean): Promise<ImportedFile[]>;
    /** Accepts dropped or generated files. */
    store(file: Blob, name: string, onProgress?: (fraction: number) => void): Promise<ImportedFile>;
    open(locator: string): Promise<ByteSource>;
    exists(locator: string): Promise<boolean>;
    /** Deletes a file the app created. Never touches files the user picked. */
    remove(locator: string): Promise<void>;
    /** Every app-owned file, for finding unused storage. */
    list(): Promise<{ locator: string; size: number }[]>;
  };
  /** Returns null when the user cancels the save dialog. */
  createExport(suggestedName: string, mimeType: string): Promise<{ sink: ExportSink; locator: string } | null>;
  settings: { get<T>(key: string): Promise<T | undefined>; set(key: string, value: unknown): Promise<void> };
  storage: { status(): Promise<StorageStatus | null>; requestPersistence(): Promise<boolean> };
  chooseProjectFolder: (() => Promise<string | null>) | null;
  native: NativeEncoder | null;
}
