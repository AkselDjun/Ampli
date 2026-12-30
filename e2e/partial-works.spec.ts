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
const pick = (at: Page | Locator, group: string, name: string) => at.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).click();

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
    else await ask.getByRole('button', { name: '+ Розетки' }).click();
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
  else if (label.startsWith('Вписать приборы')) await card(page, d => d.getByRole('button', { name: '+ Водонагреватель' }).click());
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
