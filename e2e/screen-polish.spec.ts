import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const open = async (page: Page, hash = '') => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  });
  await page.goto('/' + hash);
};

test.describe('phone 320 × 640', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('keeps acceptance tab names whole and the more tab readable', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await open(page, '#work');
    const tabs = page.getByRole('tablist', { name: 'Разделы приёмки' }).getByRole('tab');
    await expect(tabs.last()).toBeVisible();
    for (const t of await tabs.all()) {
      const box = (await t.boundingBox())!;
      expect(box.height).toBeLessThanOrEqual(48);
    }
    const tools = page.locator('nav[aria-label="Разделы"] .tab-tools');
    const fits = await tools.evaluate(el => [...el.querySelectorAll<HTMLElement>('span:not(.vh):not(.ab-dot)')].filter(s => s.offsetWidth > 0).every(s => s.scrollWidth <= s.clientWidth));
    expect(fits).toBe(true);
  });

  test('puts the sort button next to the room tabs', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await open(page);
    await expect(page.locator('.rows .row').first()).toBeVisible();
    const sort = (await page.getByRole('button', { name: /Порядок групп/ }).boundingBox())!;
    const rooms = (await page.getByRole('group', { name: 'Помещения' }).boundingBox())!;
    expect(sort.y).toBeLessThan(rooms.y + rooms.height);
    expect(sort.x).toBeGreaterThanOrEqual(rooms.x + rooms.width - 1);
  });

  test('does not cover the estimate with sticky totals on a short phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await open(page, '#estimate');
    const tot = page.locator('[data-tour-view="estimate"] .est-ks');
    await expect(tot).toBeVisible();
    expect(await tot.evaluate(el => getComputedStyle(el).position)).toBe('static');
  });
});

test.describe('landscape phone 740 × 360', () => {
  test.use({ viewport: { width: 740, height: 360 } });

  test('scrolls the page footer with the content so the section stays readable', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await open(page, '#estimate');
    await expect(page.getByRole('button', { name: 'Excel' })).toBeInViewport();
    const foot = page.locator('.sheet[data-kind=page]:not([hidden]) .sheet-foot');
    await expect(foot).not.toBeInViewport();
  });
});

test.describe('wide desktop 1920 × 1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('shows the whole project name and puts the estimate total above the content', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop layout');
    await open(page, '#estimate');
    const name = page.locator('.pj-name');
    expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const view = page.locator('[data-tour-view="estimate"]');
    const body = (await view.locator('.rep-main').boundingBox())!;
    const tot = view.locator('.est-ks');
    await expect(tot).toBeInViewport();
    const box = (await tot.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(body.y);
    expect(box.width).toBeGreaterThan(body.width);
    await expect(tot.locator('.ks-k').first()).toHaveCSS('font-family', /Ampli Sans/);
  });
});
