import { expect, test } from '@playwright/test';
import { addToTimeline, clips, importMedia, near, newProject, open, pixel, seek } from './helpers';

const RED = [200, 30, 30], BLUE = [30, 60, 200];

test('import, cut, trim, undo, play, and find it all after a reload', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4', 'green.png');
  await addToTimeline(page, 'clip.mp4');
  await expect(clips(page)).toHaveCount(1);
  await seek(page, 10); near(await pixel(page, 0.5, 0.3), RED);
  await seek(page, 59); near(await pixel(page, 0.5, 0.3), RED);
  await seek(page, 60); near(await pixel(page, 0.5, 0.3), BLUE);
  await page.keyboard.press('s');
  await expect(clips(page)).toHaveCount(2);
  await clips(page).first().click();
  await page.keyboard.press('Shift+Delete');
  await expect(clips(page)).toHaveCount(1);
  await seek(page, 0); near(await pixel(page, 0.5, 0.3), BLUE);
  await page.keyboard.press('Control+z');
  await expect(clips(page)).toHaveCount(2);
  await seek(page, 0); near(await pixel(page, 0.5, 0.3), RED);

  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: /Pause/ })).toBeVisible();
  await expect.poll(async () => +(await page.getByTestId('preview-canvas').getAttribute('data-frame'))!, { timeout: 8000 }).toBeGreaterThan(62);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  await page.reload();
  await expect(clips(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'All projects' }).click();
  await expect(page.getByText('Test film')).toBeVisible();
  await expect(page.locator('li img')).toBeVisible();
  expect(errors).toEqual([]);
});

test('drag clips, snap, trim by edge, and block collisions', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  await page.keyboard.press('Control+d');
  await expect(clips(page)).toHaveCount(2);
  const b = (await clips(page).nth(1).boundingBox())!, a = (await clips(page).first().boundingBox())!;
  expect(Math.abs(b.x - (a.x + a.width))).toBeLessThan(1.5);
  await page.mouse.move(b.x + 100, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 20, { steps: 5 }); await page.mouse.up();
  expect((await clips(page).nth(1).boundingBox())!.x).toBeCloseTo(b.x + 100, -1);
  // Dragging back into the first clip stops at its edge.
  await page.mouse.move(b.x + 200, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 104, b.y + 20, { steps: 8 }); await page.mouse.up();
  expect((await clips(page).nth(1).boundingBox())!.x).toBeCloseTo(b.x, 0);
  const n = (await clips(page).nth(1).boundingBox())!;
  await page.mouse.move(n.x + n.width - 3, n.y + 25); await page.mouse.down(); await page.mouse.move(n.x + n.width - 123, n.y + 25, { steps: 6 }); await page.mouse.up();
  expect((await clips(page).nth(1).boundingBox())!.width).toBeCloseTo(n.width - 120, -1);
  await page.keyboard.press('Control+z');
  expect((await clips(page).nth(1).boundingBox())!.width).toBeCloseTo(n.width, 0);
  expect(errors).toEqual([]);
});

test('effects, chroma key, text, speed and reverse reach the preview', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4', 'green.png');
  await addToTimeline(page, 'clip.mp4');
  await page.getByRole('tab', { name: 'Effects' }).first().click();
  await page.getByRole('button', { name: 'Black and white' }).click();
  await expect.poll(async () => { const [r, g] = await pixel(page, 0.5, 0.3); return Math.abs(r - g); }).toBeLessThan(6);
  await page.keyboard.press('Control+z');
  await page.getByRole('tab', { name: 'Video' }).click();
  await page.getByLabel('Play in reverse').check();
  await expect.poll(async () => (await pixel(page, 0.5, 0.3))[2]).toBeGreaterThan(150);
  await seek(page, 100); near(await pixel(page, 0.5, 0.3), RED);
  await page.getByLabel('Speed value').fill('2'); await page.keyboard.press('Enter');
  await seek(page, 50); near(await pixel(page, 0.5, 0.3), RED);

  // The keyed image goes on a new track above, so the video shows through the green.
  await seek(page, 10);
  await page.getByRole('tab', { name: 'Media' }).click();
  await page.getByRole('button', { name: 'Add track' }).click();
  await page.getByRole('menuitem', { name: 'Video track' }).click();
  await addToTimeline(page, 'green.png');
  await seek(page, 10);
  near(await pixel(page, 0.1, 0.3), [0, 255, 0]);
  await page.getByRole('button', { name: 'Chroma key' }).click();
  await page.getByLabel('Remove a color').check();
  await expect.poll(async () => (await pixel(page, 0.1, 0.3))[2]).toBeGreaterThan(150);
  near(await pixel(page, 0.5, 0.5), [255, 204, 0], 60);

  await page.getByRole('tab', { name: 'Text' }).first().click();
  const before = await clips(page).count();
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(clips(page)).toHaveCount(before + 1);
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Hello');
  await expect(page.getByRole('button', { name: 'text clip Title' })).toContainText('Hello');
  expect(errors).toEqual([]);
});

test('clicking one of several selected clips selects just that one', async ({ page }) => {
  await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  await page.keyboard.press('Control+d');
  await page.keyboard.press('Control+a');
  await expect(page.locator('[data-testid=clip][aria-pressed=true]')).toHaveCount(2);
  await clips(page).first().click();
  await expect(page.locator('[data-testid=clip][aria-pressed=true]')).toHaveCount(1);
});

test('broken files are refused with a reason', async ({ page }) => {
  await open(page);
  await newProject(page);
  await importMedia(page, 'broken.mp4');
  await expect(page.getByRole('alert')).toContainText('broken.mp4');
  await expect(page.getByText('No media yet')).toBeVisible();
});

test('tools: scenes, stabilize, freeze, detach, beats, proxy, subtitles, voiceover', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await importMedia(page, 'clip.mp4');
  await addToTimeline(page, 'clip.mp4');
  await page.getByRole('tab', { name: 'AI tools' }).click();
  await page.getByRole('button', { name: 'Split at scene changes' }).click();
  await expect(clips(page)).toHaveCount(2);
  await clips(page).first().click();
  await page.getByRole('button', { name: 'Stabilization' }).click();
  await page.getByRole('button', { name: 'Analyze clip' }).click();
  await expect(page.getByRole('checkbox', { name: 'Stabilize' })).toBeChecked({ timeout: 20_000 });
  await seek(page, 20);
  await clips(page).first().click();
  await page.getByRole('button', { name: 'Freeze frame at playhead' }).click();
  await expect(clips(page)).toHaveCount(4);
  await clips(page).first().click();
  await page.getByRole('tab', { name: 'Audio' }).first().click();
  await page.getByRole('button', { name: 'Detach audio from video' }).click();
  await expect(clips(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Record microphone' }).click();
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(clips(page)).toHaveCount(6);
  await page.getByRole('tab', { name: 'Text' }).first().click();
  const fc = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import SRT or VTT' }).click();
  await (await fc).setFiles('test-results-fixtures/subs.srt');
  await expect(clips(page)).toHaveCount(8);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Subtitles as SRT' }).click();
  expect((await dl).suggestedFilename()).toBe('Test film.srt');
  await page.getByRole('tab', { name: 'Media' }).click();
  await page.getByRole('button', { name: 'clip.mp4', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Create proxy' }).click();
  await expect(page.getByText('Proxy', { exact: true })).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
