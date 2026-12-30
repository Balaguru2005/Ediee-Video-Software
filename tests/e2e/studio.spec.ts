import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { addToTimeline, clips, file, importMedia, near, newProject, open, pixel, seek } from './helpers';

const start = async (page: Parameters<typeof open>[0]) => { const errors = await open(page); await newProject(page); await importMedia(page, 'clip.mp4'); await addToTimeline(page, 'clip.mp4'); await seek(page, 10); return errors; };

test('an effect layer changes everything below it and only while it plays', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('tab', { name: 'Effects' }).first().click();
  await page.getByRole('button', { name: 'Add effect layer' }).click();
  await expect(clips(page)).toHaveCount(2);
  near(await pixel(page, 0.5, 0.3), [200, 30, 30]);
  await page.getByRole('button', { name: 'Black and white' }).click();
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.3); return Math.max(...p) - Math.min(...p); }).toBeLessThan(6);
  await seek(page, 5);
  near(await pixel(page, 0.5, 0.3), [200, 30, 30]);
  expect(errors).toEqual([]);
});

test('templates add editable text and stickers can loop', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('tab', { name: 'Text' }).first().click();
  await page.screenshot({ path: test.info().outputPath('templates.png') });
  const tile = page.getByRole('button', { name: 'Golden title template' }), look = () => tile.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const still = await look();
  await tile.hover();
  await expect.poll(look, { intervals: [80] }).not.toBe(still);
  await page.getByLabel('Template type').selectOption('Lists and quotes');
  await expect(tile).toHaveCount(0);
  await page.getByRole('button', { name: 'Three steps template' }).click();
  await expect(clips(page)).toHaveCount(4);
  await seek(page, 90);
  await page.screenshot({ path: test.info().outputPath('steps.png') });
  await page.keyboard.press('Control+z');
  await expect(clips(page)).toHaveCount(1);
  await seek(page, 10);
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(clips(page)).toHaveCount(2);
  await page.getByRole('tab', { name: 'Animate' }).click();
  await page.getByLabel('Motion', { exact: true }).selectOption('bounce');
  // Half a second in, the disc is at the top of its bounce, so its old lower edge shows footage.
  await seek(page, 15);
  near(await pixel(page, 0.5, 0.62), [200, 30, 30]);
  await seek(page, 30);
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.62); return p[1] - p[0]; }).toBeGreaterThan(60);
  expect(errors).toEqual([]);
});

test('a speed ramp keeps one clip, still splits, and can be removed', async ({ page }) => {
  const errors = await start(page);
  await clips(page).first().click();
  await page.getByRole('button', { name: 'Slow middle' }).click();
  await expect(clips(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Remove speed ramp' })).toBeVisible();
  await seek(page, 20);
  await page.keyboard.press('s');
  await expect(clips(page)).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: 'Remove speed ramp' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('captions highlight the spoken word', async ({ page }) => {
  const errors = await start(page), srt = test.info().outputPath('c.srt');
  writeFileSync(srt, '1\n00:00:00,000 --> 00:00:04,000\nthis is how every single word lights up in turn\n');
  await page.getByRole('tab', { name: 'Text' }).first().click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import SRT or VTT' }).click();
  await (await chooser).setFiles(srt);
  await expect(clips(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Shorten captions' }).click();
  await expect(clips(page)).toHaveCount(4);
  for (const [i, look] of ['Boxed word', 'Growing word', 'Glow word', 'Single word'].entries()) {
    await page.getByRole('button', { name: look }).click();
    await seek(page, 20 + i);
    await page.getByTestId('preview-canvas').screenshot({ path: test.info().outputPath(`caption-${i}.png`) });
  }
  expect(errors).toEqual([]);
});

test('clips are cut to the beat of the music', async ({ page }) => {
  const rate = 16000, n = rate * 8, wav = Buffer.alloc(44 + n * 2), dir = test.info().outputPath('click.wav');
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const k = i % (rate / 2); wav.writeInt16LE(Math.round(20000 * Math.exp(-k / 300) * Math.sin(k * 0.12)), 44 + i * 2); }
  writeFileSync(dir, wav);
  const errors = await start(page);
  await clips(page).first().click();
  await page.keyboard.press('Control+d');
  await expect(clips(page)).toHaveCount(2);
  await page.keyboard.press('Home');
  await page.getByRole('tab', { name: 'Media' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import media' }).click();
  await (await chooser).setFiles(dir);
  await addToTimeline(page, 'click.wav');
  await expect(clips(page)).toHaveCount(3);
  await page.keyboard.press('Control+a');
  await page.getByRole('tab', { name: 'Audio' }).first().click();
  await page.getByRole('button', { name: 'Cut clips to the beat' }).click();
  await expect(page.getByText(/Cut 2 clips to 1(19|20|21)/)).toBeVisible();
  const box = async (i: number) => (await clips(page).filter({ hasText: 'clip.mp4' }).nth(i).boundingBox())!, a = await box(0), b = await box(1);
  // Two beats at 120 BPM is one second: 30 frames of 4 pixels.
  expect(Math.abs(a.width - 120)).toBeLessThan(6);
  expect(Math.abs(b.x - a.x - 120)).toBeLessThan(6);
  expect(errors).toEqual([]);
});

test('an asset pack folder fills filters and stickers', async ({ page }) => {
  const dir = test.info().outputPath('My pack');
  mkdirSync(dir, { recursive: true });
  // Swaps red and blue.
  writeFileSync(`${dir}/Swap.cube`, `LUT_3D_SIZE 2\n${Array.from({ length: 8 }, (_, i) => `${i >> 2} ${(i >> 1) & 1} ${i & 1}`).join('\n')}\n`);
  writeFileSync(`${dir}/notes.txt`, 'ignored');
  copyFileSync(file('green.png'), `${dir}/Leaf.png`);
  const errors = await start(page);
  await clips(page).first().click();
  await seek(page, 10);
  await page.getByRole('tab', { name: 'Filters' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import asset pack folder' }).click();
  await (await chooser).setFiles(dir);
  await expect(page.getByText('Added 1 filters, 1 stickers and 0 fonts; skipped 1 other files.')).toBeVisible();
  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.3); return p[2] - p[0]; }).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Vivid', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Swap', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await page.getByRole('button', { name: 'Leaf', exact: true }).click();
  await expect(clips(page)).toHaveCount(2);
  expect(errors).toEqual([]);
});
