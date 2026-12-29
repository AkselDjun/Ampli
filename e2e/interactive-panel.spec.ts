import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const openPanel = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Щиток' }).click();
  const pane = page.getByRole('region', { name: 'Аппараты щитка' });
  await expect(pane.getByRole('button', { name: /УЗО .*: Кухня\./ })).toBeVisible();
  return pane;
};

const center = async (page: Page, name: RegExp) => {
  const b = await page.getByRole('region', { name: 'Аппараты щитка' }).getByRole('button', { name }).boundingBox();
  if (!b) throw new Error('нет модуля');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

for (const theme of ['light', 'dark'] as const) {
  test(`«Что отключится», ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: УЗО помещения обесточивает только группы под ним`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const pane = await openPanel(page);
    await pane.getByRole('button', { name: 'Что отключится' }).click();
    const uzo = pane.getByRole('button', { name: /УЗО .*: Комнаты\./ });
    await uzo.click();
    await expect(uzo).toHaveAttribute('aria-pressed', 'true');
    await expect(pane.getByText(/^Без питания 3 группы/)).toBeVisible();
    await expect(pane.getByText('Помещения: Комнаты.')).toBeVisible();
    await expect(pane.getByText(/Кухня|Ванная/).filter({ hasText: 'Помещения' })).toHaveCount(0);
    await pane.getByRole('button', { name: /Вводной автомат/ }).click();
    await expect(pane.getByText(/^Без питания 14 групп/)).toBeVisible();
    await pane.getByRole('button', { name: 'Включить всё' }).click();
    await expect(pane.getByText(/Нажмите на вводной, УЗО или автомат/)).toBeVisible();
    await pane.getByRole('button', { name: 'Готово' }).click();
    await expect(pane.getByRole('button', { name: 'Что отключится' })).toBeVisible();
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`«КЗ в группе», ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: у щитка выбивает ввод, в конце линии только группу`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    const pane = await openPanel(page);
    await pane.getByRole('button', { name: 'КЗ в группе' }).click();
    await pane.getByLabel('Группа').selectOption({ label: '01 Свет: комнаты · B10' });
    await pane.getByLabel('Место КЗ').fill('0');
    await expect(pane.getByText(/Селективности нет: вместе с 01 B10 отключится вводной C50/)).toBeVisible();
    await expect(pane.getByRole('button', { name: /Вводной автомат/ })).toHaveClass(/kz-off/);
    await pane.getByText('На корпус', { exact: true }).click({ force: true });
    await pane.getByLabel('Место КЗ').fill('17');
    await expect(pane.getByText(/УЗО «Комнаты», без питания 3 группы/)).toBeVisible();
    await pane.getByRole('button', { name: 'Готово' }).click();
    await expect(pane.getByRole('button', { name: 'КЗ в группе' })).toBeVisible();
  });
}

test('наведение на УЗО показывает его группы и нагрузку', async ({ page, isMobile }) => {
  test.skip(isMobile, 'наведение только на компьютере');
  const pane = await openPanel(page);
  await pane.getByRole('button', { name: /УЗО .*: Кухня\./ }).hover();
  await expect(page.getByText(/^При срабатывании отключит 5 групп$/)).toBeVisible();
  await expect(page.getByText('Нагрузка', { exact: true }).filter({ visible: true })).toBeVisible();
});

test('перетаскивание мышью под УЗО другого помещения спрашивает и переносит группу', async ({ page, isMobile }) => {
  test.skip(isMobile, 'мышь только на компьютере');
  const pane = await openPanel(page);
  const from = await center(page, /03 Розетки: гостиная, \S+\. Открыть группу/);
  const to = await center(page, /\. 06 .*Открыть группу/);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Перенести «Розетки: гостиная» в помещение «Кухня»?');
  await ask.getByRole('button', { name: 'Перенести' }).click();
  await expect(ask).toBeHidden();
  await pane.getByRole('button', { name: /Розетки: гостиная, \S+\. Открыть группу/ }).click();
  await expect(page.getByRole('region', { name: 'Розетки: гостиная' }).getByText('Кухня', { exact: true })).toBeVisible();
});

test('на телефоне смахивание по щитку прокручивает страницу, а долгое нажатие перетаскивает модуль', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'касания только на телефоне');
  await openPanel(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  const from = await center(page, /03 Розетки: гостиная, \S+\. Открыть группу/);
  const target = page.getByRole('button', { name: /\. 06 .*Открыть группу/ });
  const edge = { x: page.viewportSize()!.width - 28, y: from.y };
  const name = page.getByText('Розетки: гостиная', { exact: true });
  const shown = await name.count();
  await touch('touchStart', from);
  await expect(name).toHaveCount(shown + 1);
  for (let k = 1; k <= 8; k++) await touch('touchMove', { x: from.x + (edge.x - from.x) * k / 8, y: from.y });
  await expect.poll(async () => ((await target.boundingBox())?.x ?? Infinity) < edge.x - 60).toBe(true);
  await touch('touchMove', { x: edge.x - 70, y: from.y });
  const to = await center(page, /\. 06 .*Открыть группу/);
  await touch('touchMove', to);
  await touch('touchEnd');
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('в помещение «Кухня»');
  await ask.getByRole('button', { name: 'Отмена' }).click();
  await expect(ask).toBeHidden();
  await page.getByRole('button', { name: /03 Розетки: гостиная, \S+\. Открыть группу/ }).evaluate(e => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
  const start = await center(page, /03 Розетки: гостиная, \S+\. Открыть группу/);
  await touch('touchStart', start);
  for (let k = 1; k <= 6; k++) await touch('touchMove', { x: start.x, y: start.y - k * 30 });
  await touch('touchEnd');
  await expect.poll(async () => (await center(page, /03 Розетки: гостиная, \S+\. Открыть группу/)).y).toBeLessThan(start.y - 60);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`крышка щитка, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: без крышки видны гребёнки, с крышкой щиток как у заказчика`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const pane = await openPanel(page);
    const legend = pane.locator('.pp-foot').getByText('Гребёнка', { exact: true });
    await pane.getByRole('button', { name: 'Обозначения и как пользоваться щитком' }).click();
    await expect(legend).toBeVisible();
    await page.keyboard.press('Escape');
    await pane.getByRole('button', { name: 'Поставить крышку' }).click();
    await expect(legend).toHaveCount(0);
    await expect(pane.getByRole('button', { name: /УЗО .*: Кухня\./ })).toBeVisible();
    await pane.getByRole('button', { name: 'Снять крышку' }).click();
    await pane.getByRole('button', { name: 'Обозначения и как пользоваться щитком' }).click();
    await expect(legend).toBeVisible();
    await page.keyboard.press('Escape');
  });
}
