import { expect, test } from '@playwright/test';

/** Firefox notes that Three.js fills some textures later; nothing is wrong with the picture. */
const HARMLESS = /incurring lazy initialization|After reporting 32, no further warnings/;

for (const [name, width, height] of [['wide', 1440, 900], ['phone', 390, 844]] as const) {
  for (const beat of [0, 3, 8, 13]) {
    test(`${name} at beat ${beat} draws without errors`, async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !HARMLESS.test(m.text())) problems.push(m.text()); });
      page.on('pageerror', (e) => problems.push(String(e)));
      await page.setViewportSize({ width, height });
      await page.goto(`/?beat=${beat}`);
      await page.locator('html[data-ready]').waitFor();
      const shot = await page.locator('#scene').screenshot({ path: `test-results/${name}-${beat}.png` });
      expect(problems).toEqual([]);
      expect(shot.length).toBeGreaterThan(150_000);    // a flat picture of this size packs into a few KB
    });
  }
}

test('the scene comes back after the browser drops its graphics, as phones do', async ({ page }) => {
  await page.goto('/?beat=8');
  await page.locator('html[data-ready]').waitFor();
  await page.addStyleTag({ content: '#music, h1 { visibility: hidden }' });
  const before = await page.locator('#scene').screenshot();
  await page.evaluate(async () => {
    const lose = document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    await new Promise((r) => setTimeout(r, 300));
    lose.restoreContext();
  });
  await page.waitForTimeout(4000);
  const after = await page.locator('#scene').screenshot({ path: 'test-results/restored.png' });
  expect(await page.locator('#scene').count()).toBe(1);
  expect(after.length / before.length).toBeGreaterThan(0.97);     // a scene without its sand or sky packs much smaller
  expect(after.length / before.length).toBeLessThan(1.03);
});
