import { expect, test } from '@playwright/test';

for (const [name, width, height] of [['wide', 1440, 900], ['phone', 390, 844]] as const) {
  for (const beat of [0, 3, 8, 13]) {
    test(`${name} at beat ${beat} draws without errors`, async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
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
