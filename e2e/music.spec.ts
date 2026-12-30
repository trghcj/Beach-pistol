import { expect, test, type Page } from '@playwright/test';

/** A WAV file with a click on every beat. */
function clickTrack(bpm: number, seconds: number): Buffer {
  const rate = 8000, n = rate * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  const beat = (60 / bpm) * rate;
  for (let i = 0; i < n; i++) {
    const t = i % beat;
    b.writeInt16LE(Math.round(20000 * Math.sin((2 * Math.PI * 200 * t) / rate) * Math.exp(-t / (rate * 0.012))), 44 + i * 2);
  }
  return b;
}
const choose = (page: Page, name = 'click-90.wav') =>
  page.getByLabel('Choose a file').setInputFiles({ name, mimeType: 'audio/wav', buffer: clickTrack(90, 12) });
const beat = (page: Page) => page.locator('#beats').getAttribute('data-beat');
const songTime = (page: Page) => page.evaluate(() => (document.querySelector('audio') as HTMLAudioElement).currentTime);
const open = async (page: Page) => { await page.goto('/'); await page.locator('html[data-ready]').waitFor(); };

const NO_FILES = 'WebKit for Windows cannot play chosen files, not even on an empty page';

test('a chosen song plays, its beat is found, and pause stops it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit' && process.platform === 'win32', NO_FILES);
  await open(page);
  await choose(page);
  await expect(page.locator('#song')).toHaveText('click-90.wav');
  await expect(page.locator('#bpm')).toHaveText('90 BPM');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect.poll(() => songTime(page)).toBeGreaterThan(0.5);
  await page.getByRole('button', { name: 'Pause' }).click();
  const at = await songTime(page);
  await page.waitForTimeout(400);
  expect(await songTime(page)).toBe(at);
});

test('bad links explain themselves while the scene keeps moving', async ({ page }) => {
  await open(page);
  const field = page.getByLabel('Audio link'), message = page.getByRole('status');
  await field.fill('hello');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(message).toHaveText("That doesn't look like a link. Paste the full address, starting with https://");
  await field.fill('http://example.com/a.mp3');
  await field.press('Enter');
  await expect(message).toHaveText('This site can only play https links. Try the same link with https:// or choose a file.');
  await page.route('https://songs.test/**', (r) => r.fulfill({ status: 404, body: 'gone' }));
  await field.fill('https://songs.test/a.mp3');
  await field.press('Enter');
  await expect(message).toHaveText("That link didn't play. It may not be an audio file, or the site may not allow it.");
  const before = await beat(page);
  await expect.poll(() => beat(page)).not.toBe(before);
});

test('a site that hides its samples still plays, and tapping sets the tempo', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit' && process.platform === 'win32', 'this build of WebKit loads audio past the test route');
  await page.route('https://songs.test/**', (r) => r.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': 'https://other.test' }, body: clickTrack(90, 12) }));
  await open(page);
  await page.getByLabel('Audio link').fill('https://songs.test/song.wav');
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('status')).toHaveText("Playing. This site doesn't let us find the beat, so tap along with Tap tempo.");
  await expect.poll(() => songTime(page)).toBeGreaterThan(0.2);
  const tap = page.getByRole('button', { name: 'Tap tempo' });
  for (let i = 0; i < 5; i++) { await tap.click(); await page.waitForTimeout(600); }
  await expect(page.locator('#bpm')).not.toHaveText('66 BPM');
});

test('a file name is shown as plain text', async ({ page }) => {
  await open(page);
  await choose(page, '<img src=x onerror=alert(1)>.wav');
  await expect(page.locator('#song')).toHaveText('<img src=x onerror=alert(1)>.wav');
  await expect(page.locator('#song img')).toHaveCount(0);
});

test('the controls fade while a song plays, and come back', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit' && process.platform === 'win32', NO_FILES);
  await open(page);
  await choose(page);
  const bar = page.locator('#music');
  await expect(bar).toHaveCSS('opacity', '0', { timeout: 9000 });
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 310);
  await expect(bar).toHaveCSS('opacity', '1');
  await expect(bar).toHaveCSS('opacity', '0', { timeout: 9000 });
  await page.keyboard.press('Tab');
  await expect(bar).toHaveCSS('opacity', '1');
});

for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`controls are labeled, big enough and on screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const more = page.getByRole('button', { name: 'Music', exact: true });
    expect(await more.isVisible()).toBe(height < 520);     // folded at first where it would hide the scene
    if (await more.isVisible()) await more.click();
    await page.screenshot({ path: `test-results/ui-${width}.png` });
    const small = await page.locator('#music').evaluate((bar) => [...bar.querySelectorAll<HTMLElement>('button, input, select')]
      .map((e) => ({ e, target: e.matches('[type=file]') ? e.parentElement! : e }))
      .filter(({ target }) => target.offsetParent !== null)
      .map(({ e, target }) => ({ id: e.id, h: target.getBoundingClientRect().height, name: e.getAttribute('aria-label') || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent }))
      .filter((c) => c.h < 44 || !c.name?.trim()));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const box = (await page.locator('#music').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  });
}

test('with reduced motion the scene waits, assembled, until Play', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  expect(await beat(page)).toBe('8');
  await page.waitForTimeout(1500);
  expect(await beat(page)).toBe('8');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => beat(page)).not.toBe('8');
});

test('without WebGL 2 there is a picture and an explanation, and music still works', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) { return a[0] === 'webgl2' ? null : real.apply(this, a); } as never;
  });
  await open(page);
  await expect(page.locator('#still')).toBeVisible();
  expect(await page.locator('#still').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(800);
  await expect(page.getByText("Your browser can't show the 3D scene. Try an up-to-date Chrome, Edge, Safari or Firefox.")).toBeVisible();
  if (browserName === 'webkit' && process.platform === 'win32') return;      // NO_FILES
  await choose(page);
  await expect.poll(() => songTime(page)).toBeGreaterThan(0.3);
});

test('nothing is requested from other sites', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173|blob:|data:)/.test(r.url())) outside.push(r.url()); });
  await open(page);
  await page.waitForTimeout(500);
  expect(outside).toEqual([]);
});

test('a file that is not audio is called a file, not a link', async ({ page }) => {
  await open(page);
  await page.getByLabel('Choose a file').setInputFiles({ name: 'notes.wav', mimeType: 'audio/wav', buffer: Buffer.from('not a sound') });
  await expect(page.getByRole('status')).toHaveText("That file didn't play. Your browser may not support its format.");
});
