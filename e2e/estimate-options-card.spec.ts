import { expect, test } from '@playwright/test';
import { go } from './nav';

test('варианты и кнопки ссылки не выходят за край карточки «Для клиента»', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await go(page, 'Смета: работы и материалы');
  const card = page.getByRole('region', { name: 'Для клиента', exact: true });
  await expect(card.getByRole('button', { name: 'Скопировать ссылку для клиента' })).toBeVisible();
  for (const width of isMobile ? [320, 390] : [1000, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 });
    await expect.poll(() => card.evaluate(el => el.scrollWidth - el.clientWidth), { message: `ширина ${width}` }).toBeLessThanOrEqual(0);
  }
});
