import { expect, test } from '@playwright/test';
import { addToTimeline, clips, importMedia, newProject, open, pixel, seek } from './helpers';

test('filters replace each other and stickers land above the footage', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  await seek(page, 10);
  await clips(page).first().click();
  await seek(page, 10);
  await page.getByRole('tab', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'Vivid', exact: true }).click();
  await page.getByRole('button', { name: 'Charcoal', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vivid', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.3); return Math.max(...p) - Math.min(...p); }).toBeLessThan(6);
  await page.getByRole('button', { name: 'No filter' }).click();
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.3); return p[0] - p[1]; }).toBeGreaterThan(100);

  await page.getByRole('tab', { name: 'Stickers' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(clips(page)).toHaveCount(2);
  // Green disc, left of the tick, over red footage.
  await expect.poll(async () => { const p = await pixel(page, 0.5, 0.4); return p[1] - p[0]; }).toBeGreaterThan(80);
  await page.screenshot({ path: test.info().outputPath('stickers.png') });
  // A second sticker at the same time must not be hidden or refused, and the same artwork is stored once.
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(clips(page)).toHaveCount(3);
  await page.getByRole('tab', { name: 'Filters' }).click();
  await page.screenshot({ path: test.info().outputPath('filters.png') });
  await page.getByRole('tab', { name: 'Media' }).click();
  await expect(page.getByRole('button', { name: 'Sticker Check.png', exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('voice looks set the audio controls and Natural clears them', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  await page.getByRole('tab', { name: 'Audio' }).last().click();
  await page.getByRole('button', { name: 'Phone call' }).click();
  await expect(page.getByLabel('Low value')).toHaveValue('-24');
  await page.getByRole('button', { name: 'Giant voice' }).click();
  await expect(page.getByLabel('Pitch value')).toHaveValue('-7');
  await page.getByRole('button', { name: 'Robot' }).click();
  await expect(page.getByLabel('Voice', { exact: true })).toHaveValue('robot');
  await page.getByRole('button', { name: 'Natural' }).click();
  await expect(page.getByLabel('Voice', { exact: true })).toHaveValue('none');
  await expect(page.getByLabel('Pitch value')).toHaveValue('0');
  await expect(page.getByLabel('Low value')).toHaveValue('0');
  expect(errors).toEqual([]);
});
