import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const SHOTS = process.env.PART_SHOTS;

const scan = async (page: Page) => {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return res.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);
};
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};
const main = (page: Page): Locator => page.getByRole('group', { name: 'Главное действие' }).getByRole('button');
const pick = async (at: Page | Locator, group: string, name: string) => {
  const box = at.getByRole('group', { name: group });
  await box.getByRole('radio', { name, exact: true }).or(box.getByRole('button', { name, exact: true })).first().click();
};

const start = async (page: Page, scen: string) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await page.getByRole('button', { name: /^Создать сво/ }).first().click();
  const dlg = page.getByRole('dialog', { name: 'Новый проект' });
  await dlg.getByRole('radio', { name: 'Частичные работы' }).check();
  await dlg.getByRole('radio', { name: scen }).check();
  await dlg.getByRole('button', { name: 'Собрать черновик' }).click();
  await expect(page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Порядок' })).toBeVisible();
};

const card = async (page: Page, fill: (d: Locator) => Promise<void>) => {
  const d = page.getByRole('dialog', { name: /^Линия \d+/ });
  await fill(d);
  await d.getByRole('button', { name: 'Готово' }).click();
  await expect(d).toBeHidden();
};

const answer = async (page: Page, label: string) => {
  if (label === 'Вписать вводной автомат') {
    if (await main(page).isVisible()) await main(page).click();
    await pick(page, 'Вводной автомат, А', '40');
    return;
  }
  if (label === 'Вписать автоматы линий' || label === 'Вписать автоматы щитка') {
    if (await main(page).isVisible()) await main(page).click();
    await page.getByRole('button', { name: 'Добавить автомат C16' }).click();
    const ask = page.getByRole('region', { name: 'Куда идёт автомат' });
    const known = ask.getByRole('button', { name: /^\d\d / });
    if (await known.count()) await known.first().click();
    else await ask.getByRole('button', { name: 'Розетки' }).click();
    await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Работы' }).click();
    return;
  }
  await main(page).click();
  if (label === 'Выбрать, что меняем') await page.getByRole('dialog').getByRole('button', { name: 'Заменить всё', exact: true }).click();
  else if (label.startsWith('Осмотреть линию')) await card(page, async d => {
    await pick(d, 'Откуда знаете', 'Осмотрел');
    await pick(d, 'Жилы', 'Медь');
    await pick(d, 'Сечение, мм²', '2,5');
    await pick(d, 'Защитный проводник PE', 'Есть');
  });
  else if (label.startsWith('Вписать приборы')) await card(page, d => d.getByRole('button', { name: 'Водонагреватель' }).click());
  else if (label.startsWith('Вписать длину')) await card(page, d => d.getByLabel('Длина нового кабеля, м').fill('12'));
  else if (label.startsWith('Вписать метры')) await card(page, async d => {
    const f = d.getByRole('group', { name: 'Кабель до новых точек' }).getByRole('textbox');
    for (let i = 0; i < await f.count(); i++) await f.nth(i).fill('3');
  });
};

const toSteps = async (page: Page) => {
  const seen: string[] = [];
  const need = page.getByRole('group', { name: 'Добавить автомат линии' });
  for (let i = 0; i < 25; i++) {
    const next = main(page);
    await expect(next.or(need).first()).toBeVisible();
    const label = await next.isVisible() ? await next.innerText() : seen.includes('Вписать вводной автомат') || seen.includes('Вписать автоматы щитка') ? 'Вписать автоматы линий' : 'Вписать вводной автомат';
    seen.push(label);
    if (/^(Начать работы|Искать неисправность|К порядку работ)$/.test(label)) {
      await next.click();
      return seen;
    }
    await answer(page, label);
  }
  throw new Error('до порядка работ не дошли: ' + seen.join(' → '));
};

const throughSteps = async (page: Page, each?: (title: string) => Promise<void>) => {
  const titles: string[] = [];
  const cur = page.getByRole('main').getByRole('heading', { level: 2 }).nth(1);
  for (let i = 0; i < 40; i++) {
    const label = await main(page).innerText();
    if (label === 'Открыть отчёт') return titles;
    const title = await cur.innerText();
    titles.push(title);
    await each?.(title);
    await main(page).click();
    await expect.poll(async () => (await main(page).innerText()) === 'Открыть отчёт' || (await cur.innerText()) !== title).toBe(true);
  }
  throw new Error('шаги не кончаются: ' + titles.join(' → '));
};

const SCENARIOS: [string, string | RegExp][] = [
  ['Кухня или комната', 'Замена линии'],
  ['Линия или розетки', /Новая линия|Кабель к точкам|новые точки/],
  ['Мощный прибор', 'Новая линия «Варочная панель»'],
  ['Замена щитка', 'Замена корпуса щитка'],
  ['Перенос точек', 'перенос'],
  ['Доделать за другим', /Замена линии|Новая линия/]
];

for (const [scen, done] of SCENARIOS) {
  test(`«${scen}»: главная кнопка ведёт от создания до отчёта`, async ({ page }) => {
    test.setTimeout(60_000);
    await start(page, scen);
    await toSteps(page);
    const titles = await throughSteps(page);
    expect(titles[0]).toBe('Сфотографировать, как было');
    const cut = titles.findIndex(t => /^(Отключить ввод|Обесточить линии)$/.test(t));
    const work = titles.findIndex(t => /^(Демонтаж|Поставить аппараты|Заменить щиток)/.test(t));
    expect(cut).toBeGreaterThan(-1);
    if (work > -1) expect(cut).toBeLessThan(work);
    await main(page).click();
    await expect(page.getByRole('region', { name: 'Что сделано' })).toContainText(done);
    await expect(page.getByRole('region', { name: 'Что сделано' }).getByText('Осталось сделать')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Что не проверяли' })).toContainText('СП 4.04.04-2023');
    expect(await wide(page)).toBeLessThanOrEqual(0);
  });
}

test('«Неисправность»: поиск по признаку, что нашли и что сделали попадают в отчёт', async ({ page }) => {
  await start(page, 'Неисправность');
  await toSteps(page);
  const titles = await throughSteps(page, async title => {
    if (title !== 'Найти неисправность') return;
    await pick(page, 'Что происходит', 'Греется или пахнет');
    await expect(page.getByText('Отключите линию и проверьте указателем, что напряжения нет.')).toBeVisible();
    await page.getByLabel('Что нашли').fill('Ослаб зажим нуля');
    await page.getByLabel('Что сделали').fill('Заменил клемму');
  });
  expect(titles).toContain('Найти неисправность');
  await main(page).click();
  const f = page.getByRole('region', { name: 'Неисправность' });
  await expect(f).toContainText('Ослаб зажим нуля');
  await expect(f).toContainText('Заменил клемму');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`порядок работ, сравнение щитка и отчёт доступны, тема ${scheme}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page, 'Кухня или комната');
    await toSteps(page);
    expect(await scan(page)).toEqual([]);
    const nav = page.getByRole('navigation', { name: 'Разделы' });
    await nav.getByRole('button', { name: 'Щиток' }).click();
    await page.getByRole('radio', { name: 'Сравнить' }).check();
    const edge = page.getByRole('slider', { name: /Граница/ });
    await edge.press('Home');
    await expect(edge).toHaveAttribute('aria-valuetext', 'Видно, что станет');
    await edge.press('End');
    await expect(edge).toHaveAttribute('aria-valuetext', 'Видно, что было');
    await edge.fill('50');
    await expect(page.getByRole('list', { name: 'Изменения в щитке' }).getByRole('listitem').first()).toBeVisible();
    expect(await scan(page)).toEqual([]);
    await shot(page, scheme + '-1-compare');
    await nav.getByRole('button', { name: 'Порядок' }).click();
    await throughSteps(page, async title => {
      if (/^(Обесточить|Отключить|Поставить)/.test(title)) await shot(page, scheme + '-2-' + title.split(' ')[0]);
      if (title !== 'Измерить линии') return;
      await page.getByRole('textbox', { name: 'Изоляция, МОм' }).first().fill('0,2');
      await expect(page.getByText('Изоляция меньше 0,5 МОм')).toBeVisible();
      expect(await scan(page)).toEqual([]);
      await shot(page, scheme + '-3-measure');
    });
    await main(page).click();
    await expect(page.getByText(/Остались нарушения/)).toBeVisible();
    await page.getByLabel('Своя рекомендация').fill('Проверить щиток через год');
    await page.getByRole('button', { name: 'Добавить', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Своя рекомендация' })).toContainText('Проверить щиток через год');
    expect(await scan(page)).toEqual([]);
    await page.evaluate(() => scrollTo(0, 0));
    await shot(page, scheme + '-4-report');
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Скачать PDF' }).click();
    expect((await file).suggestedFilename()).toMatch(/^Отчёт о работах.*\.pdf$/);
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`запись фразой становится карточками и попадает в комнату, тема ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page, 'Кухня или комната');
    const box = page.getByLabel('Записать фразой');
    await expect(page.getByRole('button', { name: 'Продиктовать' })).toBeVisible();
    await box.fill('На кухне добавить три розетки и духовку три с половиной киловатта, старая линия розеток алюминий 2,5 без заземления. Искрит выключатель у двери');
    const cards = page.getByRole('list', { name: 'Что записать' }).getByRole('listitem');
    await expect(cards).toHaveCount(4);
    await expect(main(page)).toBeHidden();
    await expect(cards.nth(1)).toContainText('3,5 кВт');
    await expect(cards.nth(2)).toContainText('алюминий 2,5 мм², без PE');
    expect(await scan(page)).toEqual([]);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await shot(page, scheme + '-5-say');
    await page.getByRole('button', { name: 'Записать 4' }).click();
    await expect(box).toHaveValue('');
    await expect(page.getByRole('region', { name: 'Кухня' })).toContainText('Духовой шкаф');
    await shot(page, scheme + '-6-said');
  });
}

const drawnPanel = async (page: Page): Promise<Buffer> => Buffer.from(await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 700;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8a8f94';
  g.fillRect(0, 0, 1200, 700);
  ['C25', 'C16', 'C10'].forEach((t, i) => {
    g.fillStyle = '#f4f4f2';
    g.fillRect(180 + i * 280, 120, 260, 460);
    g.fillStyle = '#22262a';
    g.font = '600 54px Arial, sans-serif';
    g.fillText(t, 210 + i * 280, 240);
    g.fillRect(270 + i * 280, 330, 80, 150);
  });
  return c.toDataURL('image/png').split(',')[1];
}), 'base64');

test('номиналы с фото щитка становятся черновиком и попадают в щиток после подтверждения', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, 'Замена щитка');
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Щиток' }).click();
  await page.getByTestId('pw-panel-shot').setInputFiles({ name: 'panel.png', mimeType: 'image/png', buffer: await drawnPanel(page) });
  const box = page.getByRole('region', { name: 'Аппараты с фото' });
  await expect(box.getByRole('status')).toContainText('Нашли 3 аппарата', { timeout: 60_000 });
  await expect(box.getByRole('combobox', { name: 'Номинал, аппарат 2' }).locator('option:checked')).toHaveText('C16 А');
  expect(await scan(page)).toEqual([]);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  await shot(page, 'light-7-photo');
  await box.getByRole('button', { name: 'Всё верно, добавить 3' }).click();
  await expect(box).toBeHidden();
  await expect(page.getByRole('main')).toContainText('C16');
});

const planOf = async (page: Page) => {
  await page.getByRole('region', { name: 'План', exact: true }).getByRole('button', { name: 'Добавить план' }).click();
  const walls = page.getByRole('dialog', { name: 'План квартиры' });
  await walls.getByLabel('Ширина, м').fill('5');
  await walls.getByLabel('Длина, м').fill('4');
  await walls.getByRole('button', { name: 'Открыть чистый лист' }).click();
  await walls.getByRole('button', { name: 'Добавить помещение 3 × 3 м в центре' }).focus();
  await page.keyboard.press('Enter');
  await expect(walls.getByRole('radio', { name: 'Чертежи' })).toHaveCount(0);
  await walls.getByRole('button', { name: 'Готово', exact: true }).last().click();
  const map = page.getByRole('dialog', { name: 'План работ' });
  await expect(map).toBeVisible();
  return map;
};

const tapAt = async (page: Page, map: Locator, x: number, y: number) => {
  const sheet = map.getByRole('group', { name: /^План: / });
  let was = '';
  await expect.poll(async () => { const now = JSON.stringify(await sheet.boundingBox()); const same = now === was; was = now; return same; }).toBe(true);
  const b = await sheet.boundingBox();
  if (!b) throw new Error('no plan');
  await page.mouse.click(b.x + b.width * x, b.y + b.height * y);
};

for (const scheme of ['light', 'dark'] as const) {
  test(`точки на плане: было, стало, 3D и шаги, тема ${scheme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await start(page, 'Кухня или комната');
    await toSteps(page);
    await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Работы' }).click();
    const map = await planOf(page);
    await map.getByRole('button', { name: 'Поставить щиток' }).click();
    await tapAt(page, map, 0.25, 0.8);
    const places = [[0.3, 0.13], [0.45, 0.13], [0.6, 0.13], [0.75, 0.13], [0.79, 0.35], [0.79, 0.6], [0.5, 0.5], [0.35, 0.86], [0.6, 0.86], [0.21, 0.4], [0.7, 0.86], [0.5, 0.3]];
    const tray = map.getByRole('group', { name: 'Что поставить на план' });
    for (const [x, y] of places) {
      if (!await tray.getByRole('button', { name: /осталось/ }).count()) break;
      await tapAt(page, map, x, y);
    }
    await expect(tray.getByRole('button', { name: /осталось/ })).toHaveCount(0);
    await tapAt(page, map, 0.3, 0.13);
    const own = map.getByRole('region', { name: 'Выбранная точка' });
    await own.getByRole('group', { name: 'Что делаем' }).getByRole('button', { name: /Перенос/ }).click();
    await expect(map.getByText(/^Нажмите на новое место/)).toBeVisible();
    await expect(tray.getByRole('button', { name: /новое место/ })).toHaveCount(1);
    await tapAt(page, map, 0.21, 0.25);
    await expect(tray.getByRole('button', { name: /новое место/ })).toHaveCount(0);
    expect(await scan(page)).toEqual([]);
    await shot(page, scheme + '-7-map');
    await map.getByRole('radio', { name: 'Было и стало' }).check();
    const edge = map.getByRole('slider', { name: /Граница/ });
    await edge.press('Home');
    await expect(map.getByRole('button', { name: /перенос, старое место/ })).toHaveCount(0);
    await expect(map.getByRole('button', { name: /перенос, новое место/ })).toHaveCount(1);
    await edge.press('End');
    await expect(map.getByRole('button', { name: /перенос, старое место/ })).toHaveCount(1);
    await expect(map.getByRole('button', { name: /перенос, новое место/ })).toHaveCount(0);
    await edge.fill('50');
    await shot(page, scheme + '-8-split');
    await map.getByLabel('Только изменения').check();
    await expect(map.getByRole('button', { name: /перенос/ })).toHaveCount(2);
    expect(await scan(page)).toEqual([]);
    await shot(page, scheme + '-9-diff');
    await map.getByRole('radio', { name: '3D' }).check();
    await expect(map.locator('.v3-stage')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
    await shot(page, scheme + '-10-flat');
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await map.getByRole('button', { name: 'Готово', exact: true }).click();
    await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Порядок' }).click();
    const step = page.getByRole('region', { name: 'Шаг на плане' });
    await throughSteps(page, async title => {
      if (!/^(Обесточить|Отключить|Демонт|Снять|Проложить|Поставить)/.test(title)) return;
      await expect(step).toBeVisible();
      await step.scrollIntoViewIfNeeded();
      expect(await scan(page)).toEqual([]);
      await shot(page, scheme + '-11-' + title.replace(/\W+/g, '') + title.length);
    });
  });
}

test('главная кнопка стоит полосой по краям страницы и не закрывает содержимое', async ({ page, isMobile }) => {
  await start(page, 'Кухня или комната');
  const foot = page.locator('.pw-foot');
  await expect(foot).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bar = await foot.boundingBox();
  const last = await page.locator('.pw-main > :last-child').first().boundingBox();
  if (!bar || !last) throw new Error('нет полосы или списка помещений');
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
  if (!isMobile) await expect(foot).toContainText('Проверить на месте');
});
