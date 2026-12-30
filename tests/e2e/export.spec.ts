import { expect, test } from '@playwright/test';
import { addToTimeline, exportVideo, importMedia, inspect, near, newProject, open } from './helpers';

test('MP4 export matches the timeline in picture, sound and length', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  const f = await exportVideo(page, async (p) => { await p.getByLabel('Resolution').selectOption('720'); });
  expect(f.name).toBe('Test film.mp4');
  const r = await inspect(page, f.path, [0.5, 1.9, 2.1, 3.5]);
  expect(r).toMatchObject({ width: 1280, height: 720, video: 'avc', audio: 'aac' });
  expect(r.duration).toBeCloseTo(4, 1);
  near(r.colors[0]!, [200, 30, 30]); near(r.colors[1]!, [200, 30, 30]); near(r.colors[2]!, [30, 60, 200]); near(r.colors[3]!, [30, 60, 200]);
  for (const v of r.rms) expect(v).toBeCloseTo(0.283, 1);
  await expect(page.getByTestId('export-queue')).toContainText('Done');
  expect(errors).toEqual([]);
});

for (const [container, codec, video, audio] of [['webm', 'vp9', 'vp9', 'opus'], ['mov', 'h265', 'hevc', 'aac'], ['mp4', 'av1', 'av1', 'aac']] as const)
  test(`exports ${codec} in ${container}`, async ({ page }) => {
    await open(page);
    await newProject(page);
    await importMedia(page, 'clip.webm');
    await addToTimeline(page, 'clip.webm');
    await page.getByLabel('Speed value').fill('4'); await page.keyboard.press('Enter');
    const f = await exportVideo(page, async (p) => { await p.getByLabel('Resolution').selectOption('480'); await p.getByLabel('Format').selectOption(container); await p.getByLabel('Codec').selectOption(codec);
      // Some machines, such as the build servers, have no H.265 encoder. The app must then say so and not offer the export.
      const go = p.getByRole('button', { name: 'Choose location and export' }), no = p.getByText('This device cannot encode');
      await expect(go.and(p.locator(':enabled')).or(no)).toBeVisible();
      if (codec === 'h265' && await no.isVisible()) { await expect(go).toBeDisabled(); test.skip(true, 'No H.265 encoder on this machine'); } });
    const r = await inspect(page, f.path, [0.2, 0.8]);
    expect(r).toMatchObject({ height: 480, video, audio });
    expect(r.duration).toBeCloseTo(1, 1);
    near(r.colors[0]!, [200, 30, 30], 50); near(r.colors[1]!, [30, 60, 200], 50);
  });

test('an export can be cancelled', async ({ page }) => {
  await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+d');
  await page.getByRole('banner').getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Choose location and export' }).click();
  await page.getByTestId('export-queue').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('export-queue')).toContainText('Cancelled');
});
