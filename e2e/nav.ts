import type { Page } from '@playwright/test';
import { openDrawer, toolsGo } from './drawer';

const SECTION: Record<string, [string, string?]> = {
  'Смета: работы и материалы': ['Смета'],
  'Расчёт групп и основания': ['Приёмка', 'Расчёт'],
  'Однолинейная схема': ['Приёмка', 'Схема А3'],
  'Замеры на щитке': ['Щиток', 'Замеры'],
  'Приёмка': ['Приёмка'],
};

const section = async (page: Page, name: string, tab?: string): Promise<void> => {
  const sheet = page.getByRole('dialog', { name });
  if (!(await sheet.isVisible())) await page.locator('nav.tabs').getByRole('button', { name: new RegExp('^' + name) }).click();
  await sheet.waitFor();
  if (tab) await sheet.getByRole('tab', { name: new RegExp('^' + tab) }).click();
};

const TOOLS: Record<string, string> = {
  'Прикинуть цену': 'Прикинуть цену',
};

const ADD: Record<string, string> = {
  'Собрать группы из комнат': 'Из комнат',
  'Тёплый пол': 'Тёплый пол',
  'Слаботочка: интернет, ТВ, камеры': 'Слаботочка',
};

export const go = async (page: Page, to: string): Promise<void> => {
  const back = page.locator('.ab-back');
  if (await back.isVisible()) await back.click();
  if (SECTION[to]) {
    await section(page, ...SECTION[to]);
    return;
  }
  if (TOOLS[to]) {
    await toolsGo(page, TOOLS[to]);
    return;
  }
  if (ADD[to]) {
    await page.locator('nav.tabs').getByRole('button', { name: /^Группы/ }).click();
    await page.getByRole('button', { name: 'Добавить группу', exact: true }).locator('visible=true').first().click();
    await page.getByRole('menuitem', { name: ADD[to] }).click();
    return;
  }
  if (to === 'Сравнить варианты') {
    await section(page, 'Смета');
    await unfold(page, 'Варианты для заказчика');
    await page.getByRole('dialog', { name: 'Смета' }).getByRole('button', { name: 'Сравнить состав щитка' }).click();
    return;
  }
  if (to === 'Печать отчёта' || to === 'Печать отчёта в PDF') {
    await section(page, 'Смета');
    await page.getByRole('dialog', { name: 'Смета' }).getByRole('button', { name: 'Печать', exact: true }).click();
    return;
  }
  if (to === 'Тёмная тема') {
    await page.getByRole('button', { name: /^Мои данные/ }).click();
    const my = page.getByRole('dialog', { name: 'Мои данные' });
    await my.getByRole('button', { name: /^Вид и версия/ }).click();
    await my.getByRole('radio', { name: 'Тёмная' }).check();
    await page.keyboard.press('Escape');
    return;
  }
  if (to === 'Мои данные') {
    await page.getByRole('button', { name: /^Мои данные/ }).click();
    return;
  }
  const d = await openDrawer(page);
  if (to === 'Проекты') await d.getByRole('button', { name: 'Все проекты' }).click();
  else if (to === 'Новый проект') await d.getByRole('button', { name: /^Новый проект/ }).click();
  else if (to === 'Параметры сети') await d.getByRole('button', { name: 'Изменить параметры сети' }).click();
  else throw new Error('Unknown destination: ' + to);
};

export const printOne = async (page: Page, name: string): Promise<void> => {
  await page.getByRole('button', { name: 'Напечатать один документ' }).click();
  await page.getByRole('menuitem', { name }).click();
};

export const unfold = async (page: Page, title: string): Promise<void> => {
  await page.locator('.sheet:not([hidden]) :is([data-tour-view="estimate"] .ks-page, .wk-folds)').locator('visible=true').first().waitFor();
  const row = page.locator('details.est-f:not([open]) > summary').filter({ hasText: title });
  if (await row.count()) await row.click();
};
