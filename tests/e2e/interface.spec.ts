import { expect, test, type Locator } from '@playwright/test';
import { addToTimeline, importMedia, newProject, open } from './helpers';

/** Average colour of the picture inside a tile. */
const mean = (tile: Locator) => tile.locator('canvas').evaluate((c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, o = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) o[k]! += d[i + k]! / (d.length / 4); return o; });

test('effects, filters and transitions show their result on the clip before they are used', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'green.png');
  await addToTimeline(page, 'green.png');
  const tile = (name: string) => page.getByRole('button', { name, exact: true });
  await page.getByRole('tab', { name: 'Effects' }).first().click();
  await page.getByLabel('Effect type').selectOption('Color');
  // Green becomes grey in one tile and magenta in the other.
  await expect.poll(async () => { const [r, g] = await mean(tile('Black and white')); return g! > 40 && Math.abs(r! - g!) < 6; }).toBe(true);
  await page.getByLabel('Effect type').selectOption('Stylize');
  await expect(tile('Black and white')).toHaveCount(0);
  await expect.poll(async () => { const [r, g, b] = await mean(tile('Negative')); return b! > g! + 60 && r! > g! + 20; }).toBe(true);
  await page.getByRole('tab', { name: 'Transitions' }).click();
  await page.getByLabel('Transition type').selectOption('3D');
  await expect(tile('Cube 3D')).toBeVisible();
  await expect(tile('Wipe')).toHaveCount(0);
  await page.getByLabel('Transition type').selectOption('all');
  await page.getByLabel('Search transitions').fill('wipe');
  await expect(tile('Cube 3D')).toHaveCount(0);
  const wipe = tile('Wipe');
  await wipe.scrollIntoViewIfNeeded();
  const still = await expect.poll(async () => (await mean(wipe))[1]!).toBeGreaterThan(40).then(() => mean(wipe));
  await wipe.hover();
  await expect.poll(async () => Math.abs((await mean(wipe))[1]! - still[1]!), { intervals: [80] }).toBeGreaterThan(15);
  expect(errors).toEqual([]);
});

test('a shape on the first page starts a project in that shape, and it can be changed inside', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('button', { name: 'Start vertical 9:16' }).click();
  const c = page.getByTestId('preview-canvas'), ratio = () => c.evaluate((e: HTMLCanvasElement) => e.width / e.height);
  await expect.poll(ratio).toBeCloseTo(9 / 16, 1);
  await page.getByRole('button', { name: /^Square 1:1/ }).click();
  await expect.poll(ratio).toBeCloseTo(1, 1);
  await page.keyboard.press('Control+z');
  await expect.poll(ratio).toBeCloseTo(9 / 16, 1);
  expect(errors).toEqual([]);
});

test('on a phone every main control stays on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await open(page);
  await newProject(page);
  for (const name of ['Export', 'Fit timeline to window', 'Play (Space)', 'Add track']) {
    const b = (await page.getByRole('button', { name }).first().boundingBox())!;
    expect(b.x, name).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, name).toBeLessThanOrEqual(390);
  }
});

test('tiles show the project\'s own picture even if it arrives while the stock photo is still loading', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route(/\/sample\.webp/, async (r) => { if (r.request().resourceType() === 'image') await held; await r.continue(); });
  await open(page);
  await newProject(page);
  const asked = page.waitForRequest((r) => r.url().includes('/sample.webp') && r.resourceType() === 'image');
  await page.getByRole('tab', { name: 'Effects' }).first().click();
  await asked;
  await page.getByRole('tab', { name: 'Media' }).click();
  await importMedia(page, 'green.png');
  await addToTimeline(page, 'green.png');
  await page.getByRole('tab', { name: 'Effects' }).first().click();
  await page.getByLabel('Effect type').selectOption('Stylize');
  await page.waitForTimeout(500);
  release();
  await expect.poll(async () => { const [r, g, b] = await mean(page.getByRole('button', { name: 'Negative', exact: true })); return b! > g! + 60 && r! > g! + 20; }).toBe(true);
});

test('long button names wrap instead of running out of the button', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  const spill = (name: RegExp) => page.getByRole('button', { name }).first().evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return Math.max(c.left - t.left, t.right - c.right, c.top - t.top, t.bottom - c.bottom); });
  for (const width of [1440, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    await page.getByRole('tab', { name: 'AI tools' }).click();
    expect(await spill(/^Download Whisper Tamil/), `${width}`).toBeLessThanOrEqual(0);
    await page.getByRole('tab', { name: 'Effects', exact: true }).first().click();
    expect(await spill(/^Import LUT/), `${width}`).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});
