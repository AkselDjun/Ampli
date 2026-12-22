import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const STUB = `(() => {
  const first = { page_title: document.title, page_location: location.href, page_referrer: document.referrer };
  const send = a => fetch('https://region1.google-analytics.com/g/collect', { method: 'POST', mode: 'no-cors', body: JSON.stringify([...a]) });
  const old = window.dataLayer.slice();
  window.dataLayer.push = a => send(a);
  old.forEach(send);
  send(['event', 'page_view', first]);
})()`;

const listen = async (page: Page): Promise<{ scripts: string[]; hits: string[] }> => {
  const scripts: string[] = [];
  const hits: string[] = [];
  await page.context().route('https://www.googletagmanager.com/**', r => {
    scripts.push(r.request().url());
    return r.fulfill({ contentType: 'text/javascript', body: STUB });
  });
  await page.context().route('https://*.google-analytics.com/**', r => {
    hits.push(r.request().postData() ?? '');
    return r.fulfill({ status: 204 });
  });
  return { scripts, hits };
};

const start = async (page: Page, theme = 'light'): Promise<string[]> => {
  const csp: string[] = [];
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) csp.push(m.text()); });
  await page.addInitScript(t => {
    if (window !== window.top || location.protocol === 'about:') return;
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-theme', t);
  }, theme);
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  return csp;
};

const ask = (page: Page) => page.getByRole('region', { name: 'Статистика использования' });

test('до согласия запросов к Google нет, после отказа тоже', async ({ page }) => {
  const net = await listen(page);
  await start(page);
  await expect(ask(page)).toBeVisible();
  expect(net.scripts).toEqual([]);
  await ask(page).getByRole('button', { name: 'Отклонить' }).click();
  await page.reload();
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(ask(page)).toHaveCount(0);
  expect(net.scripts).toEqual([]);
});

test('после согласия уходят только названия разделов', async ({ page }) => {
  const net = await listen(page);
  const csp = await start(page);
  await ask(page).getByRole('button', { name: 'Разрешить' }).click();
  await expect.poll(() => net.hits.filter(h => h.includes('"page_view"')).length).toBe(1);
  expect(net.hits.join()).toContain('"page_view",{"page_title":"Группы"');
  await page.locator('nav.tabs').getByRole('button', { name: /^Смета/ }).click();
  await expect.poll(() => net.hits.some(h => h.includes('"page_title":"Смета"') && h.includes('"page_view"'))).toBe(true);
  expect(net.scripts).toHaveLength(1);
  expect(net.hits.join()).not.toContain('#');
  expect(net.hits.join()).not.toContain('Пример');
  expect(csp).toEqual([]);
});

for (const theme of ['light', 'dark']) {
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844], [320, 568]]) {
    test(`вопрос о статистике не мешает кнопкам: ${theme} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await start(page, theme);
      const box = await ask(page).boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      const tabs = await page.locator('nav.tabs').boundingBox();
      const apart = box!.y + box!.height <= tabs!.y || tabs!.y + tabs!.height <= box!.y;
      expect(apart).toBe(true);
      const axe = await new AxeBuilder({ page }).include('.stats-ask').analyze();
      expect(axe.violations).toEqual([]);
      await page.screenshot({ path: `test-results/stats-${theme}-${width}.png` });
    });
  }
}

test('страницы калькуляторов считаются после согласия', async ({ page }) => {
  const net = await listen(page);
  await page.goto('/calc/cable.html');
  await ask(page).getByRole('button', { name: 'Разрешить' }).click();
  await expect.poll(() => net.hits.some(h => h.includes('/calc/cable"') && h.includes('"page_view"'))).toBe(true);
});
