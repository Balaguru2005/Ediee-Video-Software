import { devices, expect, test, type Page } from '@playwright/test';
import { clips, importMedia, newProject, open } from './helpers';

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

/** A finger moving across the screen, through the browser's own touch handling. */
async function swipe(page: Page, from: [number, number], to: [number, number]) {
  const c = await page.context().newCDPSession(page), pt = (k: number) => [{ x: from[0] + (to[0] - from[0]) * k, y: from[1] + (to[1] - from[1]) * k }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) });
  for (let i = 1; i <= 10; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(i / 10) }); await page.waitForTimeout(16); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const inView = async (page: Page, name: string) => {
  const b = (await page.getByRole('button', { name }).first().boundingBox())!, v = page.viewportSize()!;
  expect(b.x, name).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, name).toBeLessThanOrEqual(v.width);
  expect(b.y + b.height, name).toBeLessThanOrEqual(v.height);
};

test('a clip is added, selected, moved and split with fingers only', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Library' }).tap();
  await importMedia(page, 'clip.mp4');
  await page.getByRole('button', { name: 'Add clip.mp4 to timeline' }).tap();
  await expect(page.getByTestId('preview-canvas')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Close panel' }).tap();
  await expect(page.getByRole('region', { name: 'Library' })).toBeHidden();
  const c = clips(page).first(), x = async () => (await c.boundingBox())!.x, start = () => c.evaluate((e: HTMLElement) => e.style.left);
  // Unselect, then swipe across the clip: the timeline may scroll, but the clip keeps its place.
  await page.getByTestId('ruler').tap({ position: { x: 30, y: 22 } });
  await page.keyboard.press('Escape');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  const b = (await c.boundingBox())!, y = b.y + b.height / 2;
  await swipe(page, [b.x + 120, y], [b.x + 30, y]);
  expect(await start()).toBe('0px');
  await expect(c).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('timeline-scroll').evaluate((e) => { e.scrollLeft = 0; });
  await page.touchscreen.tap(b.x + 60, y);
  await expect(c).toHaveAttribute('aria-pressed', 'true');
  const before = await x();
  await swipe(page, [before + 60, y], [before + 130, y]);
  expect(parseFloat(await start())).toBeGreaterThan(30);
  await page.getByRole('button', { name: 'Clip actions' }).tap();
  await expect(page.getByRole('menuitem', { name: /^Duplicate/ })).toBeVisible();
  await page.getByRole('menuitem', { name: /^Duplicate/ }).tap();
  // The copy lies beyond the edge of a narrow screen.
  await page.getByRole('button', { name: 'Fit timeline to window' }).tap();
  await expect(clips(page)).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('everything fits upright and sideways, and panels open and close', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  for (const size of [{ width: 360, height: 640 }, { width: 412, height: 839 }, { width: 839, height: 412 }, { width: 820, height: 1180 }]) {
    await page.setViewportSize(size);
    for (const name of ['Export', 'Library', 'Properties', 'Play (Space)', 'Add track', 'Fit timeline to window']) await inView(page, name);
    const box = (await page.getByTestId('preview-canvas').boundingBox())!;
    expect(box.height, JSON.stringify(size)).toBeGreaterThan(80);
    await page.getByRole('button', { name: 'Library' }).tap();
    const tab = page.getByRole('tab', { name: 'AI tools' });
    await tab.tap();
    await expect(tab).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByRole('button', { name: 'Automatic subtitles' })).toBeVisible();
    await page.getByRole('button', { name: 'Library' }).tap();
    await expect(tab).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('Tamil subtitles become Thanglish in one step that can be undone', async ({ page }) => {
  const errors = await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Library' }).tap();
  await page.getByRole('tab', { name: 'Text' }).tap();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import SRT or VTT' }).tap();
  await (await chooser).setFiles({ name: 'ta.srt', mimeType: 'text/plain', buffer: Buffer.from('1\n00:00:00,000 --> 00:00:02,000\nஇந்த வீடியோ ரொம்ப நல்லா இருக்கு\n\n2\n00:00:02,000 --> 00:00:04,000\nசேனல்ல சப்ஸ்கிரைப் பண்ணுங்க\n') });
  const cues = page.getByRole('textbox', { name: /^Text at/ });
  await expect(cues).toHaveCount(2);
  await page.getByRole('button', { name: 'Convert to Thanglish', exact: true }).tap();
  await expect(cues.nth(0)).toHaveValue('indha video romba nalla irukku');
  await expect(cues.nth(1)).toHaveValue('channel la subscribe pannunga');
  await expect(page.getByRole('button', { name: 'Convert to Thanglish', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^Undo convert to thanglish/ }).tap();
  await expect(cues.nth(0)).toHaveValue(/இருக்கு/);
  expect(errors).toEqual([]);
});
