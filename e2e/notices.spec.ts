import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Project } from '../src/core/types';
import { flatProject, houseProject, seed, settled } from './seed';

const SHOTS = process.env.NOTICE_SHOTS;
const NOW = new Date('2026-12-30T11:40:00Z');

const scan = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await settled(page);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};

const flat = (more: Partial<Project> = {}): Project => {
  const p = flatProject();
  return {
    ...p, stage: 2, updated: NOW.getTime() - 3_600_000,
    lines: p.lines.map((l, i) => (i === 6 ? { ...l, dev: { In: 16 } } : i === 3 ? { ...l, have: ['cab'] } : l)),
    visits: [
      { id: 'v-buy', kind: 'buy', day: '2026-12-30' },
      { id: 'v-own', kind: 'own', name: 'Привезти рамки', day: '2026-12-30', time: '15:30', zone: p.lines[0].zone, repeat: 'week' },
      { id: 'v-far', kind: 'handover', day: '2027-02-20' }
    ],
    ...more
  } as Project;
};

const house = (): Project => ({ ...houseProject(), visits: [{ id: 'v-hand', kind: 'handover', day: '2026-12-31' }], signs: undefined } as Project);

const bell = (page: Page) => page.getByRole('button', { name: /^Уведомления/ });
const center = (page: Page) => page.getByRole('dialog', { name: 'Уведомления' });

test.use({ timezoneId: 'Europe/Minsk', locale: 'ru-RU', reducedMotion: 'reduce' });

const open = async (page: Page, list: Project[], theme: 'light' | 'dark' = 'light') => {
  await page.clock.install({ time: NOW });
  await page.addInitScript(at => localStorage.setItem('ampli-backup-at', String(at)), NOW.getTime());
  await seed(page, list, { theme });
  await page.goto('/');
};

const seenAll = async (page: Page) => {
  await bell(page).click();
  await center(page).getByRole('button', { name: 'Прочитать все' }).click();
  await expect(center(page).getByRole('region', { name: 'Критичные' })).toBeVisible();
};
const item = (page: Page, text: string) => center(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: text }) });

for (const theme of ['light', 'dark'] as const) {
  test(`список, настройки и форма читаются в теме ${theme}`, async ({ page }) => {
    await open(page, [flat(), house()], theme);
    await expect(bell(page)).toHaveAccessibleName('Уведомления: 4 непрочитанных');
    await shot(page, theme + '-0-bell');
    await bell(page).click();
    await expect(center(page).getByRole('region', { name: 'Накопилось раньше' })).toContainText('Нарушения на 1 объекте, старая проводка не проверена: 1.');
    await shot(page, theme + '-1-first');
    expect(await scan(page)).toEqual([]);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await center(page).getByRole('button', { name: 'Отметить прочитанным' }).click();
    await expect(center(page).getByRole('region', { name: 'Накопилось раньше' })).toHaveCount(0);
    await expect(center(page).getByRole('region', { name: 'Критичные' })).toBeVisible();
    await expect(center(page).getByRole('button', { name: 'Добавить напоминание' })).toBeFocused();
    await shot(page, theme + '-2-list');
    expect(await scan(page)).toEqual([]);
    await center(page).getByRole('radio', { name: 'Настройки' }).check({ force: true });
    await expect(center(page).getByRole('checkbox', { name: /^Опасные нарушения/ })).toBeDisabled();
    await shot(page, theme + '-3-settings');
    expect(await scan(page)).toEqual([]);
    await center(page).getByRole('radio', { name: 'Список' }).check({ force: true });
    await center(page).getByRole('button', { name: 'Добавить напоминание' }).click();
    const form = page.getByRole('dialog', { name: 'Добавить напоминание' });
    await form.getByLabel('Название').fill('Проверить затяжку клемм');
    await form.getByLabel('Где').selectOption({ label: 'Кухня' });
    await form.getByLabel('Время').fill('17:00');
    await form.getByLabel('Повтор').selectOption({ index: 1 });
    await shot(page, theme + '-4-form');
    expect(await scan(page)).toEqual([]);
    await form.getByRole('button', { name: 'Добавить', exact: true }).click();
    await expect(item(page, 'Проверить затяжку клемм')).toContainText('Кухня');
  });
}

test('напоминание с повтором выполняется, возвращается и встаёт на следующую дату', async ({ page }) => {
  await open(page, [flat()]);
  await seenAll(page);
  const own = item(page, 'Привезти рамки');
  await own.getByRole('button', { name: /^Выполнено/ }).click();
  await expect(own).toHaveCount(0);
  await expect(page.getByText(/Выполнено: Привезти рамки\. Следующий раз/)).toBeVisible();
  await page.getByRole('button', { name: 'Вернуть', exact: true }).click();
  await expect(own).toHaveCount(1);
});

test('отложенное скрыто до срока и возвращается непрочитанным без дубля', async ({ page }) => {
  await open(page, [flat()]);
  await seenAll(page);
  await item(page, 'Сегодня закупка').getByRole('button', { name: /^Отложить/ }).click();
  await page.getByRole('menuitem', { name: 'На час' }).click();
  await expect(center(page).getByRole('region', { name: 'Отложенные' })).toContainText('Отложено до 15:40');
  await shot(page, 'light-6-later');
  const over = await page.evaluate(() => {
    const t = document.querySelector('.toast')!.getBoundingClientRect();
    const b = document.querySelector('.sheet[data-name=notices] .sheet-body')!.getBoundingClientRect();
    return t.top < b.bottom - 1 && t.bottom > b.top + 1 && t.left < b.right && t.right > b.left;
  });
  expect(over).toBe(false);
  await expect(center(page).getByRole('region', { name: 'Сегодня' })).not.toContainText('закупка');
  await page.clock.fastForward('01:01:00');
  await expect(center(page).getByRole('region', { name: 'Отложенные' })).toHaveCount(0);
  await expect(item(page, 'Сегодня закупка')).toHaveCount(1);
  await expect(item(page, 'Не прочитано. Сегодня закупка')).toHaveCount(1);
});

test('опасное нарушение нельзя отложить дольше суток, а после исправления оно уходит само', async ({ page }) => {
  await open(page, [flat()]);
  await seenAll(page);
  const bad = center(page).getByRole('region', { name: 'Критичные' });
  await bad.getByRole('button', { name: /^Отложить/ }).click();
  await expect(page.getByRole('menuitem', { name: 'До завтра, 8:00' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'На неделю' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await bad.getByRole('button', { name: /^Открыть группу/ }).click();
  await expect(center(page)).toBeHidden();
  const editor = page.locator('#editor');
  await expect(editor.getByRole('textbox', { name: 'Название группы' })).toHaveValue('Варочная панель');
  await editor.getByRole('tab', { name: 'Линия и аппарат' }).click();
  await editor.getByRole('button', { name: /^Изменить.*втомат/ }).first().click();
  await page.getByLabel(/^Номинал/).selectOption('');
  await page.keyboard.press('Escape');
  const back = page.getByRole('button', { name: /назад к списку/ });
  if (await back.isVisible()) await back.click();
  await bell(page).click();
  await expect(center(page).getByRole('region', { name: 'Критичные' })).toHaveCount(0);
});

test('каждое уведомление открывает своё место', async ({ page }) => {
  await open(page, [flat(), house()]);
  const jump = async (name: RegExp) => {
    await bell(page).click();
    await center(page).getByRole('button', { name }).click();
    await expect(center(page)).toBeHidden();
  };
  await bell(page).click();
  await center(page).getByRole('button', { name: 'Прочитать все' }).click();
  await page.keyboard.press('Escape');

  await jump(/^Открыть помещение: Привезти рамки/);
  await expect(page.locator('.zone-h[data-zone="Комнаты"]')).toBeInViewport();
  await expect(page.locator('.zone-h[data-zone="Комнаты"] button')).toBeFocused();

  await jump(/^Обследовать/);
  await expect(page.getByRole('heading', { name: 'Старая проводка' }).locator('visible=true').first()).toBeVisible();
  const back = page.getByRole('button', { name: /назад к списку/ });
  if (await back.isVisible()) await back.click();

  await jump(/^Открыть замеры: Сдача завтра/);
  await expect(page.getByRole('dialog', { name: 'Щиток' }).getByRole('tab', { name: /^Замеры/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: /^Проект: Дом в Лесном/ })).toBeVisible();

  await bell(page).click();
  await item(page, 'Сдача завтра').getByText(/^Показать \d+ пункт/).click();
  await center(page).getByRole('button', { name: /чек-листа/ }).click();
  await expect(page.locator('[data-check]:not(.on)').first()).toBeInViewport();
  await expect(page.locator('[data-check]:not(.on) input').first()).toBeFocused();

  await bell(page).click();
  await center(page).getByRole('button', { name: 'Подпись заказчика' }).click();
  await expect(page.locator('#wk-signs[open]')).toBeInViewport();

  await jump(/^Где купить/);
  await expect(page.getByRole('dialog', { name: 'Где купить' })).toBeVisible();
});

test('фильтр по объекту и выключенный тип убирают лишнее', async ({ page }) => {
  await open(page, [flat(), house()]);
  await seenAll(page);
  await center(page).getByLabel('Объект').selectOption({ label: 'Дом в Лесном' });
  await expect(item(page, 'Сдача завтра')).toHaveCount(1);
  await expect(item(page, 'Сегодня закупка')).toHaveCount(0);
  await center(page).getByLabel('Объект').selectOption({ label: 'Все объекты' });
  await center(page).getByRole('radio', { name: 'Настройки' }).check({ force: true });
  await center(page).getByRole('checkbox', { name: /^Даты объектов/ }).uncheck();
  await center(page).getByRole('radio', { name: 'Список' }).check({ force: true });
  await expect(item(page, 'Сегодня закупка')).toHaveCount(0);
  await expect(item(page, 'Привезти рамки')).toHaveCount(1);
  await page.reload();
  await bell(page).click();
  await expect(center(page).getByRole('region', { name: 'Критичные' })).toBeVisible();
  await expect(item(page, 'Сегодня закупка')).toHaveCount(0);
});

test('сообщение за час до времени встаёт в шапку, не закрывает кнопки и показывается один раз', async ({ page }) => {
  await open(page, [flat()]);
  const strip = page.locator('.ab-note');
  await page.clock.runFor(4000);
  await expect(strip).toHaveCount(0);
  await page.clock.setFixedTime(NOW);
  await page.clock.resume();
  await page.clock.fastForward('00:51:00');
  await expect(strip).toContainText('Привезти рамки', { timeout: 15000 });
  await shot(page, 'light-5-strip');
  expect(await scan(page)).toEqual([]);
  const covered = await page.evaluate(() => {
    const n = document.querySelector('.ab-note')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('button,a[href],input,select')].filter(el => {
      if (el.closest('.ab-note,.skip') || !el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.top < n.bottom - 1 && r.bottom > n.top + 1 && r.left < n.right && r.right > n.left && window.scrollY === 0;
    }).map(el => el.outerHTML.slice(0, 80));
  });
  expect(covered).toEqual([]);
  await strip.getByRole('button', { name: 'Открыть помещение' }).click();
  await expect(strip).toHaveCount(0);
  await expect(page.locator('.zone-h[data-zone="Комнаты"]')).toBeInViewport();
  await page.clock.fastForward('00:01:00');
  await page.clock.runFor(6000);
  await expect(strip).toHaveCount(0);
});

test('в тихие часы сообщений нет, а список работает', async ({ page }) => {
  const late = new Date('2026-12-30T19:00:00Z');
  await page.clock.install({ time: late });
  await seed(page, [flat({ visits: [{ id: 'q', kind: 'own', name: 'Забрать ключи', day: '2026-12-30', time: '22:30' }] })]);
  await page.goto('/');
  await page.clock.runFor(8000);
  await expect(page.locator('.ab-note')).toHaveCount(0);
  await bell(page).click();
  await expect(item(page, 'Забрать ключи')).toHaveCount(1);
});

test('без сети центр открывается, действия сохраняются', async ({ page, context }) => {
  await open(page, [flat()]);
  await expect(bell(page)).toHaveAccessibleName(/непрочитан/);
  await context.setOffline(true);
  await seenAll(page);
  await item(page, 'Сегодня закупка').getByRole('button', { name: /^Выполнено/ }).click();
  await expect(item(page, 'Сегодня закупка')).toHaveCount(0);
});

test.describe('другой часовой пояс', () => {
  test.use({ timezoneId: 'Asia/Vladivostok' });
  test('день уведомления считается по часам устройства', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-30T15:00:00Z') });
    await seed(page, [flat({ visits: [{ id: 'z', kind: 'measure', day: '2026-12-31', time: '10:00' }] })]);
    await page.goto('/');
    await bell(page).click();
    await expect(item(page, 'Сегодня в 10:00 замер')).toHaveCount(1);
  });
});

test('список открывается и закрывается с клавиатуры, кнопки не мельче 44 px на телефоне', async ({ page }) => {
  await open(page, [flat(), house()]);
  await bell(page).focus();
  await page.keyboard.press('Enter');
  await expect(center(page)).toBeVisible();
  const small = await center(page).locator('button:visible').evaluateAll(list => list.filter(b => b.getBoundingClientRect().height < 43.5).map(b => b.getAttribute('aria-label') ?? b.textContent));
  if (test.info().project.name === 'phone') expect(small).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(center(page)).toBeHidden();
  await expect(bell(page)).toBeFocused();
});
