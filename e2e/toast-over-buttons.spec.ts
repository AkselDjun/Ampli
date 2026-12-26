import { expect, test } from '@playwright/test';
import { go } from './nav';

test('нажатие «Создать проект» срабатывает, пока видно сообщение о прошлом проекте', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'на компьютере сообщение не меняет место');
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '11');
  });
  await page.goto('/');
  for (const name of ['Объект на Лесной', 'Объект на Сурганова']) {
    await go(page, 'Новый проект');
    const np = page.getByRole('dialog', { name: 'Новый проект' });
    await np.getByRole('radio', { name: /Вручную/ }).check();
    await np.getByLabel('Название').fill(name);
    await np.getByRole('button', { name: 'Создать проект' }).tap();
    await expect(page.getByRole('button', { name: new RegExp('^Проект: ' + name) })).toBeVisible();
  }
});
