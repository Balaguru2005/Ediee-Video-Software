import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { constants, gunzipSync } from 'node:zlib';
import { getModel, MODELS, modelFiles } from '../../packages/ai-engine/src/registry';
import { DIR } from './make-fixtures';
import { addToTimeline, clips, importMedia, newProject, open, pixel, seek } from './helpers';

// Downloads real models (about 170 MB). Run with: AI=1 npx playwright test ai
test.skip(!process.env.AI, 'Set AI=1 to test with real models');
test.setTimeout(240_000);
test.use({ actionTimeout: 20_000 });

// Model files are kept on disk between runs and served by the dev server. The app still checks size and SHA-256 itself.
const CACHE = '.tools/model-cache';
async function cacheModel(page: Page, id: string) {
  mkdirSync(CACHE, { recursive: true });
  const map: Record<string, string> = {}, info = getModel(id);
  for (const f of modelFiles(info)) {
    const p = `${CACHE}/${createHash('sha1').update(f.url).digest('hex')}.bin`;
    if (!existsSync(p)) { const tmp = `${p}.${process.pid}`; writeFileSync(tmp, Buffer.from(await (await fetch(f.url)).arrayBuffer())); renameSync(tmp, p); }
    map[f.url] = `/@fs/${process.cwd().replace(/\\/g, '/')}/${p}`;
  }
  await page.evaluate((map) => { const real = window.fetch; window.fetch = (u, o) => real(map[String(u)] ?? u, o); }, map);
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name }).first().click();
const install = async (page: Page, name: string, ready: string) => {
  await cacheModel(page, MODELS.find((m) => m.name === name)!.id);
  await page.getByRole('button', { name: `Download ${name}` }).first().click();
  await expect(page.getByRole('button', { name: ready })).toBeVisible({ timeout: 150_000 });
};
const picture = async (name: string) => {
  if (existsSync(`${DIR}/${name}`)) return;
  writeFileSync(`${DIR}/${name}`, Buffer.from(await (await fetch(`https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/${name}`)).arrayBuffer()));
};

test('narration is spoken, then recognized back into subtitles, without network access', async ({ page, context }) => {
  const errors = await open(page);
  await newProject(page);
  await tab(page, 'AI tools');
  await install(page, 'Kokoro 82M', 'Add narration at playhead');
  await install(page, 'Whisper Tiny', 'Create subtitles from clip');
  // Anything leaving this machine from here on is a privacy bug.
  const outside: string[] = [];
  await context.route((u) => u.hostname !== 'localhost', (r) => { outside.push(r.request().url()); return r.abort(); });
  await page.getByLabel('Narration text').fill('The quick brown fox jumps over the lazy dog. Welcome to the video editor.');
  await page.getByRole('button', { name: 'Add narration at playhead' }).click();
  await expect(clips(page)).toHaveCount(1, { timeout: 100_000 });
  await clips(page).first().click();
  await page.getByLabel('Language').selectOption('en');
  await page.getByRole('button', { name: 'Create subtitles from clip' }).click();
  await expect.poll(() => clips(page).count(), { timeout: 100_000 }).toBeGreaterThan(1);
  await tab(page, 'Text');
  const text = (await page.getByRole('textbox', { name: /^Text at/ }).evaluateAll((e) => e.map((x) => (x as HTMLTextAreaElement).value))).join(' ').toLowerCase();
  console.log('HEARD:', text);
  for (const w of ['quick', 'brown', 'fox', 'lazy', 'dog', 'video', 'editor']) expect(text).toContain(w);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

/** One spoken Tamil sentence from Google FLEURS (CC BY 4.0): the first file of its archive, so only the start is fetched. */
const tamilSpeech = async () => {
  const p = `${DIR}/tamil.wav`;
  if (existsSync(p)) return;
  const r = await fetch('https://huggingface.co/datasets/google/fleurs/resolve/main/data/ta_in/audio/dev.tar.gz', { headers: { range: 'bytes=0-1500000' } });
  const tar = gunzipSync(Buffer.from(await r.arrayBuffer()), { finishFlush: constants.Z_SYNC_FLUSH });
  let at = 0;
  const size = () => parseInt(tar.toString('latin1', at + 124, at + 136), 8);
  while (!tar.toString('latin1', at, at + 100).replace(/\0.*/s, '').endsWith('.wav')) at += 512 + Math.ceil(size() / 512) * 512;
  writeFileSync(p, tar.subarray(at + 512, at + 512 + size()));
};

test('Tamil speech becomes Thanglish subtitles, timed to the voice, without network access', async ({ page, context }) => {
  await tamilSpeech();
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'tamil.wav');
  await addToTimeline(page, 'tamil.wav');
  await tab(page, 'AI tools');
  await install(page, 'Whisper Tamil', 'Create subtitles from clip');
  const outside: string[] = [];
  await context.route((u) => u.hostname !== 'localhost', (r) => { outside.push(r.request().url()); return r.abort(); });
  await clips(page).first().click();
  await page.getByLabel('Language').selectOption('ta-Latn');
  const t0 = Date.now();
  await page.getByRole('button', { name: 'Create subtitles from clip' }).click();
  await expect.poll(() => clips(page).count(), { timeout: 100_000 }).toBeGreaterThan(2);
  await tab(page, 'Text');
  const cues = page.getByRole('textbox', { name: /^Text at/ }), text = await cues.evaluateAll((e) => e.map((x) => (x as HTMLTextAreaElement).value));
  console.log(`HEARD in ${((Date.now() - t0) / 1000).toFixed(1)} s:`, text);
  expect(text.join(' ')).not.toMatch(/[\u0b80-\u0bff]/);
  for (const w of ['indha', 'munnar', 'anaithu', 'arasu', 'migavum']) expect(text.join(' ')).toContain(w);
  // The sentence lasts 14 s, and the cues cover it from start to end.
  const at = await cues.evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')!));
  console.log('TIMES:', at);
  expect(at[0]).toMatch(/00:00:0[01]:/);
  expect(at.at(-1)).toMatch(/00:00:(0[89]|1[0-3]):/);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('objects are found, followed, and kept in frame', async ({ page }) => {
  await picture('cats.jpg');
  const errors = await open(page);
  // A 3 s pan across the photo.
  const t2 = await page.context().newPage();
  await t2.goto('/icon.svg');
  const vid = await t2.evaluate(async (b64) => {
    const m = await import(/* @vite-ignore */ '/@id/' + 'mediabunny') as typeof import('mediabunny'), img = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(1280, 480), g = c.getContext('2d')!, t = new m.BufferTarget(), o = new m.Output({ format: new m.Mp4OutputFormat(), target: t }), v = new m.CanvasSource(c, { codec: 'avc', bitrate: 4e6 });
    o.addVideoTrack(v); await o.start();
    for (let i = 0; i < 90; i++) { g.fillStyle = '#777'; g.fillRect(0, 0, 1280, 480); g.drawImage(img, i * 7, 0, 640, 480); await v.add(i / 30, 1 / 30); }
    await o.finalize();
    return btoa(Array.from(new Uint8Array(t.buffer!), (x) => String.fromCharCode(x)).join(''));
  }, readFileSync(`${DIR}/cats.jpg`).toString('base64'));
  await t2.close();
  writeFileSync(`${DIR}/pan.mp4`, Buffer.from(vid, 'base64'));
  await newProject(page);
  await importMedia(page, 'pan.mp4');
  await addToTimeline(page, 'pan.mp4');
  await tab(page, 'AI tools');
  await install(page, 'YOLOS Tiny', 'Find objects at playhead');
  await page.getByRole('button', { name: 'Keep subject in frame' }).click();
  await expect(page.getByRole('group', { name: 'Keyframes' })).toBeVisible({ timeout: 100_000 });
  await page.keyboard.press('Control+z');
  await seek(page, 5);
  await page.getByRole('button', { name: 'Find objects at playhead' }).click();
  const cat = page.getByRole('button', { name: /^cat/i }).first();
  await expect(cat).toBeVisible({ timeout: 60_000 });
  await tab(page, 'Text');
  await page.keyboard.press('Home');
  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await tab(page, 'AI tools');
  await clips(page).filter({ hasText: 'pan.mp4' }).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Find objects at playhead' }).click();
  await page.getByRole('button', { name: /^cat/i }).first().click({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /^Undo follow object/ })).toBeVisible({ timeout: 100_000 });
  await clips(page).filter({ hasText: 'Outline' }).click();
  await expect(page.getByRole('group', { name: 'Keyframes' })).toBeVisible();
  const x = async (f: number) => { await seek(page, f); await tab(page, 'Text'); return +(await page.getByLabel('Position X value').inputValue()); };
  const moved = (await x(80)) - (await x(5));
  // The cat moves 525 source px in 75 frames, which is 788 canvas px.
  expect(moved).toBeGreaterThan(600);
  expect(moved).toBeLessThan(980);
  expect(errors).toEqual([]);
});

test('background removal keeps the person, and enhancing doubles an image', async ({ page }) => {
  await picture('portrait-of-woman_small.jpg');
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'portrait-of-woman_small.jpg', 'green.png');
  await addToTimeline(page, 'portrait-of-woman_small.jpg');
  await tab(page, 'AI tools');
  await install(page, 'MODNet', 'Cut out the person');
  await seek(page, 3);
  const c = page.getByTestId('preview-canvas'), black = () => c.evaluate((e: HTMLCanvasElement) => { const g = new OffscreenCanvas(e.width, e.height).getContext('2d')!; g.drawImage(e, 0, 0); const d = g.getImageData(0, 0, e.width, e.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! + d[i + 1]! + d[i + 2]! < 12) n++; return n / (d.length / 4); });
  const spots = [[0.5, 0.45], [0.58, 0.62], [0.41, 0.6]] as const, look = () => Promise.all(spots.map(([x, y]) => pixel(page, x, y)));
  const before = await black(), person = await look();
  await page.getByRole('button', { name: 'Cut out the person' }).click();
  await expect.poll(black, { timeout: 100_000 }).toBeGreaterThan(before + 0.05);
  // The middle and both edges of the face stay solid, and the backdrop is gone.
  const after = await look();
  for (const [s, was] of person.entries()) for (let i = 0; i < 3; i++) expect(Math.abs(after[s]![i]! - was[i]!)).toBeLessThan(25);
  expect(Math.max(...(await pixel(page, 0.3, 0.2)).slice(0, 3))).toBeLessThan(20);
  await c.screenshot({ path: `${DIR}/matte.png` });
  // Separating brings the background back behind the person, ready for a body effect.
  await page.getByRole('button', { name: 'Separate person, keep background' }).click();
  await expect(clips(page)).toHaveCount(2);
  await expect.poll(black).toBeLessThan(before + 0.02);
  await page.getByRole('button', { name: 'Aura', exact: true }).click();
  await seek(page, 5);
  await c.screenshot({ path: `${DIR}/aura.png` });
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(clips(page)).toHaveCount(1);
  await tab(page, 'Media');
  await addToTimeline(page, 'green.png');
  await tab(page, 'AI tools');
  await page.getByRole('button', { name: 'Enhance image', exact: true }).click();
  await install(page, 'Swin2SR 2×', 'Double size and restore detail');
  await page.getByRole('button', { name: 'Double size and restore detail' }).click();
  await expect(page.getByRole('button', { name: 'image clip green 2x.png' })).toBeVisible({ timeout: 120_000 });
  expect(errors).toEqual([]);
});
