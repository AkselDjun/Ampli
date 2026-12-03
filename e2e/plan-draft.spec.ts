import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
});

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};

const quiet = async (page: Page) => {
  for (const x of await page.getByRole('button', { name: 'Закрыть уведомление' }).all()) await x.click().catch(() => undefined);
};

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const theme of ['light', 'dark'] as const) {
  test(`новый проект по планировке, ${theme === 'dark' ? 'тёмная' : 'светлая'} тема: способ выбирается сразу, адрес сохраняется, мокрые зоны отдельно (ТКП 339-2022)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('/');
    await page.getByRole('button', { name: /Пример: двухкомнатная/ }).first().click();
    await page.getByRole('menuitem', { name: /Новый проект/ }).click();
    const np = page.getByRole('dialog', { name: 'Новый проект' });
    await quiet(page);
    await expect(np.getByRole('radio', { name: /По планировке/ })).toBeChecked();
    await expect(np.getByRole('radio', { name: /Вручную/ })).toBeVisible();
    await np.getByLabel('Адрес квартиры').fill('Минск, Притыцкого 101-45');
    expect(await scan(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    await quiet(page);
    await np.getByRole('button', { name: 'Создать и добавить фото' }).click();

    const d = page.getByRole('dialog', { name: 'Черновик по планировке' });
    await expect(d).toBeVisible();
    await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: PNG });
    await expect(d.getByRole('img', { name: /Планировка квартиры: plan.png/ })).toBeVisible();
    await d.getByLabel('Коротко о квартире и пожеланиях заказчика').fill('Трёшка, раздельный санузел, индукция, бойлер, тёплый пол в ванной');
    await expect(d.getByText('Индукционная варочная панель')).toBeVisible();
    await expect(d.getByRole('textbox', { name: 'Жилые комнаты, количество' })).toHaveValue('3');
    expect(await scan(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    await quiet(page);
    await d.getByRole('button', { name: 'Собрать черновик' }).click();

    await expect(d.getByText('Учтено из описания')).toBeVisible();
    const bath = d.getByRole('region', { name: 'Ванная' });
    await expect(bath.getByText('мокрая зона')).toBeVisible();
    await expect(bath.getByText('Водонагреватель').first()).toBeVisible();
    expect(await scan(page)).toEqual([]);
    expect(await noSideScroll(page)).toBe(true);
    await quiet(page);
    await d.getByRole('button', { name: 'Добавить группы' }).click();

    await expect(d).toBeHidden();
    await expect(page.getByText(/Группы собраны по планировке/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Минск, Притыцкого 101-45/ }).first()).toBeVisible();
  });
}

test('новый проект вручную: квартира по шаблону без окна планировки, пустой проект предлагает фото первым', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Пример: двухкомнатная/ }).first().click();
  await page.getByRole('menuitem', { name: /Новый проект/ }).click();
  let np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByRole('radio', { name: /3-комнатная/ }).check();
  await np.getByRole('button', { name: 'Создать проект' }).click();
  await expect(np).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Черновик по планировке' })).toBeHidden();
  await expect(page.getByText('Создан проект: 3-комнатная квартира')).toBeVisible();

  await page.getByRole('button', { name: /3-комнатная квартира/ }).first().click();
  await page.getByRole('menuitem', { name: /Новый проект/ }).click();
  np = page.getByRole('dialog', { name: 'Новый проект' });
  await np.getByRole('radio', { name: /Вручную/ }).check();
  await np.getByRole('radio', { name: /Пустой проект/ }).check();
  await quiet(page);
  await np.getByRole('button', { name: 'Создать проект' }).click();
  await page.getByRole('button', { name: /По фото планировки/ }).click();
  await expect(page.getByRole('dialog', { name: 'Черновик по планировке' })).toBeVisible();
});

const planImage = async (page: Page): Promise<Buffer> => {
  const p = await page.context().newPage();
  await p.setViewportSize({ width: 900, height: 640 });
  const wall = 'stroke="#222" stroke-width="8" fill="none"';
  const room = (x: number, y: number, name: string, area: string) =>
    `<text x="${x}" y="${y}" font-family="Arial" font-size="20" text-anchor="middle" fill="#333">${name}</text><text x="${x}" y="${y + 24}" font-family="Arial" font-size="16" text-anchor="middle" fill="#777">${area}</text>`;
  await p.setContent(`<body style="margin:0;background:#fff"><svg width="900" height="640" xmlns="http://www.w3.org/2000/svg">
    <rect x="30" y="30" width="840" height="580" ${wall}/>
    <line x1="330" y1="30" x2="330" y2="330" ${wall}/><line x1="30" y1="330" x2="560" y2="330" ${wall}/>
    <line x1="560" y1="30" x2="560" y2="610" ${wall}/><line x1="300" y1="330" x2="300" y2="610" ${wall}/>
    <line x1="560" y1="260" x2="870" y2="260" ${wall}/><line x1="560" y1="430" x2="870" y2="430" ${wall}/>
    <line x1="715" y1="430" x2="715" y2="610" ${wall}/>
    ${room(180, 170, 'Гостиная', '18,4 м²')}${room(445, 170, 'Спальня', '13,1 м²')}${room(165, 470, 'Детская', '11,2 м²')}
    ${room(430, 470, 'Коридор', '8,6 м²')}${room(715, 150, 'Кухня', '10,2 м²')}${room(715, 345, 'Спальня', '12,0 м²')}
    ${room(637, 520, 'Ванная', '4,1')}${room(792, 520, 'С/у', '1,4')}
  </svg></body>`);
  const shot = await p.screenshot();
  await p.close();
  return shot;
};

test('фото планировки с подписями: помещения считаются по подписям на устройстве, без запросов на чужие серверы', async ({ page }) => {
  test.setTimeout(120000);
  const foreign: string[] = [];
  page.on('request', r => { if (!r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url())) foreign.push(r.url()); });
  await page.goto('/');
  await page.getByRole('button', { name: /Пример: двухкомнатная/ }).first().click();
  await page.getByRole('menuitem', { name: /Новый проект/ }).click();
  await quiet(page);
  await page.getByRole('dialog', { name: 'Новый проект' }).getByRole('button', { name: 'Создать и добавить фото' }).click();

  const d = page.getByRole('dialog', { name: 'Черновик по планировке' });
  await d.locator('input[type=file]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: await planImage(page) });
  await expect(d.getByText('Нашли на фото')).toBeVisible({ timeout: 90000 });
  await expect(d.getByText('Спальня × 2')).toBeVisible();
  await expect(d.getByRole('textbox', { name: 'Жилые комнаты, количество' })).toHaveValue('4');
  await expect(d.getByRole('textbox', { name: 'Туалет, количество' })).toHaveValue('1');
  await expect(d.getByText('по фото').first()).toBeVisible();
  expect(await scan(page)).toEqual([]);
  expect(await noSideScroll(page)).toBe(true);

  await d.getByRole('button', { name: 'Собрать черновик' }).click();
  await expect(d.getByRole('region', { name: 'Ванная' }).getByText('мокрая зона')).toBeVisible();
  await expect(d.getByText(/Детская/).first()).toBeVisible();
  expect(foreign).toEqual([]);
});
