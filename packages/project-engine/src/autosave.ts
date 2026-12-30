export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';

/** Debounced, strictly serialized saving. A failed save stays pending and is retried. */
export class Autosave<T> {
  private queued: { value: T } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private readonly save: (value: T) => Promise<void>,
    private readonly onStatus: (s: SaveStatus, error?: unknown) => void,
    private readonly delay = 800,
    private readonly retryDelay = 5000,
  ) {}

  schedule(value: T) {
    this.queued = { value };
    this.onStatus('pending');
    this.arm(this.delay);
  }

  private arm(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Saves everything queued, including changes that arrive during the save. */
  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.running ??= this.drain().finally(() => (this.running = null));
    return this.running;
  }

  private async drain() {
    while (this.queued) {
      const job = this.queued;
      this.queued = null;
      this.onStatus('saving');
      try {
        await this.save(job.value);
      } catch (e) {
        this.queued ??= job;
        this.onStatus('error', e);
        this.arm(this.retryDelay);
        return;
      }
    }
    this.onStatus('saved');
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
