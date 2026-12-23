import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { go } from './nav';
import { editorTab, lineCard } from './editor';

const brokenWords = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    for (const span of document.querySelectorAll<HTMLElement>('.seg span, .radios span')) {
      if (!span.getClientRects().length) continue;
      const text = span.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) continue;
      const s = text.textContent ?? '';
      let i = 0;
      for (const w of s.split(/(\s+)/)) {
        if (w.trim()) {
          const r = document.createRange();
          r.setStart(text, i);
          r.setEnd(text, i + w.length);
          const lines = new Set([...r.getClientRects()].map(x => Math.round(x.top)));
          if (lines.size > 1) out.push(w);
        }
        i += w.length;
      }
    }
    return out;
  });

test.use({ viewport: { width: 320, height: 640 } });

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
});

test('never splits a word inside a segmented option on a 320 px phone', async ({ page }) => {
  await page.locator('.rows .row').filter({ hasText: 'Варочная' }).first().click();
  await editorTab(page, 'Линия и аппарат');
  await lineCard(page, 'Автомат');
  const relay = page.getByRole('radiogroup').filter({ hasText: 'Приоритетная' });
  await expect(relay).toHaveClass(/radios/);
  const opts = relay.locator('label');
  const a = await opts.nth(0).boundingBox();
  const b = await opts.nth(1).boundingBox();
  expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height - 1);
  expect(Math.round(a!.height)).toBeGreaterThanOrEqual(44);
  expect(await brokenWords(page)).toEqual([]);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Готово' }).click();
  await go(page, 'Параметры сети');
  const net = page.getByRole('region', { name: 'Параметры сети' });
  for (const t of ['Ввод', 'Щиток', 'Проводка групп']) {
    await net.getByRole('tab', { name: t }).click();
    await expect(net.getByRole('radiogroup').locator('visible=true').first()).toBeVisible();
    expect(await brokenWords(page)).toEqual([]);
  }
});

test.describe('with wider glyphs', () => {
  test.use({ bypassCSP: true });
  test('keeps the group type words whole on a 320 px phone', async ({ page }) => {
    await page.addStyleTag({ content: '*{letter-spacing:.6px !important}' });
    await page.locator('.rows .row').filter({ hasText: 'Варочная' }).first().click();
    await editorTab(page, 'Линия и аппарат');
    await expect(page.getByRole('radiogroup').filter({ hasText: 'Силовая' }).first()).toBeVisible();
    expect(await brokenWords(page)).toEqual([]);
  });
});
