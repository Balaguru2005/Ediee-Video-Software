import { useSyncExternalStore } from 'react';

/** Follows a media query, so turning a phone or resizing a window rearranges the page. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore((f) => { const m = matchMedia(query); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => matchMedia(query).matches);
}
export const PHONE = '(max-width: 639px)', SHORT = '(max-height: 500px) and (max-width: 1023px)';
/** Fingers instead of a mouse. Such devices also have less memory for models and decoders. */
export const isTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Keeps the screen on during long work, because phones stop a page once the screen goes dark. Returns the release. */
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | null = null, over = false;
  const ask = () => { if (!over && document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { if (over) void l.release(); else lock = l; }, () => {}); };
  ask();
  // The browser drops the lock whenever the page is hidden.
  document.addEventListener('visibilitychange', ask);
  return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
}
