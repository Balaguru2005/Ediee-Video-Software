import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { DIR } from './make-fixtures';

export const file = (n: string) => `${DIR}/${n}`;

/** Fails the test on any page error, and forces the plain-download export path (headless has no save dialog). */
export async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/');
  return errors;
}
export async function newProject(page: Page, name = 'Test film') {
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByTestId('preview-canvas')).toBeVisible();
}
export async function importMedia(page: Page, ...names: string[]) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import media' }).click();
  await (await chooser).setFiles(names.map(file));
}
export const addToTimeline = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).dblclick();
export const clips = (page: Page) => page.getByTestId('clip');

/** Moves to a frame and waits until the preview shows it with every edit made so far. */
export async function seek(page: Page, frame: number) {
  await page.keyboard.press('Home');
  for (let i = 0; i < Math.floor(frame / 10); i++) await page.keyboard.press('Shift+ArrowRight');
  for (let i = 0; i < frame % 10; i++) await page.keyboard.press('ArrowRight');
  const c = page.getByTestId('preview-canvas');
  // The frame number alone is not enough: the same frame may still show the picture from before an edit.
  // The app looks for changes once per animation frame, so after two of them the mark is up to date.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(c).toHaveAttribute('data-settled', 'true');
  await expect(c).toHaveAttribute('data-frame', String(frame));
}
/** Average colour of a small area of the preview at fractional coordinates. */
export const pixel = (page: Page, x: number, y: number) => page.getByTestId('preview-canvas').evaluate((c: HTMLCanvasElement, [x, y]) => {
  const t = new OffscreenCanvas(c.width, c.height).getContext('2d')!;
  t.drawImage(c, 0, 0);
  const d = t.getImageData(Math.round(x! * c.width) - 2, Math.round(y! * c.height) - 2, 4, 4).data, o = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) o[k]! += d[i + k]! / 16;
  return o.map(Math.round) as [number, number, number];
}, [x, y]);

export interface Probe { width: number; height: number; duration: number; video: string | null; audio: string | null; colors: number[][]; rms: number[] }
/** Decodes an exported file independently of the editor. */
export async function inspect(page: Page, path: string, times: number[]): Promise<Probe> {
  // A separate tab, so the checker's copy of the media library never meets the app's.
  const tab = await page.context().newPage();
  await tab.goto('/icon.svg');
  return tab.evaluate(async ({ data, times }) => {
    const m = await import(/* @vite-ignore */ '/@id/' + 'mediabunny') as typeof import('mediabunny');
    const input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BufferSource(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))) });
    const v = (await input.getPrimaryVideoTrack())!, a = await input.getPrimaryAudioTrack(), sink = new m.VideoSampleSink(v), colors: number[][] = [], rms: number[] = [];
    const g = new OffscreenCanvas(100, 100).getContext('2d')!;
    for (const t of times) { const s = (await sink.getSample(t))!; s.draw(g, 0, 0, 100, 100); s.close(); colors.push([...g.getImageData(50, 30, 1, 1).data.slice(0, 3)]); }
    if (a) for (const t of times) { const b = (await new m.AudioBufferSink(a).getBuffer(t))!.buffer.getChannelData(0); rms.push(Math.sqrt(b.reduce((x, y) => x + y * y, 0) / b.length)); }
    return { width: await v.getDisplayWidth(), height: await v.getDisplayHeight(), duration: await input.computeDuration(), video: await v.getCodec(), audio: (await a?.getCodec()) ?? null, colors, rms };
  }, { data: readFileSync(path).toString('base64'), times });
}
export async function exportVideo(page: Page, choose: (page: Page) => Promise<void> = async () => {}) {
  await page.getByRole('banner').getByRole('button', { name: 'Export' }).click();
  await choose(page);
  const dl = page.waitForEvent('download', { timeout: 50_000 });
  await page.getByRole('button', { name: 'Choose location and export' }).click();
  const d = await dl;
  return { path: await d.path(), name: d.suggestedFilename() };
}
export const near = (a: number[], b: number[], tol = 40) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${a} vs ${b}`).toBeLessThan(tol));
