import { expect, test } from '@playwright/test';
import { lines, open, photos, print } from './printing';

test('первая печать ждёт, пока документ нарисован', async ({ browser }) => {
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    const page = await browser.newPage();
    let release = () => undefined as void;
    const clicked = new Promise<void>(r => { release = r; });
    await page.route(/PrintDoc-.*\.js/, async route => {
      await clicked;
      await route.continue();
    });
    await open(page, { lines });
    await page.getByRole('button', { name: 'Напечатать один документ' }).click();
    await page.getByRole('menuitem', { name: 'Акт сдачи-приёмки', exact: true }).click();
    release();
    await page.waitForFunction(() => ((window as unknown as { printedImages?: unknown[] }).printedImages ?? []).length > 0);
    seen.push(await page.evaluate(() => (window as unknown as { printedImages: { text: number }[] }).printedImages[0].text));
    await expect(page.locator('.printdoc')).toContainText('Акт', { ignoreCase: true });
    await page.close();
  }
  expect(seen.map(n => n > 300)).toEqual([true, true, true]);
});

test('заключение по старой проводке ждёт фото замечаний', async ({ page }) => {
  const ids = Array.from({ length: 4 }, (_, i) => 'ob' + i);
  const obs = ids.map((_, i) => ({ id: 'o' + i, text: 'Оплавлена розетка ' + (i + 1), where: 'Кухня', lvl: 'fix' }));
  await open(page, { lines, photos: ids.map((id, i) => ({ id, line: 'o' + i, tag: 'old', note: '', at: 1793880000000 })), extra: { old: { metal: 'al', sec: 2.5, pe: 'no', net: 'tnc', panel: 'fuse', ins: '', age: '45', signs: [], obs } } });
  await photos(page, ids);
  expect(await print(page, 'Заключение по старой проводке')).toMatchObject({ frames: 4, ready: 4 });
});

test('акт скрытых работ ждёт фото приложения', async ({ page }) => {
  const ids = Array.from({ length: 4 }, (_, i) => 'ph' + i);
  await open(page, { lines, photos: ids.map(id => ({ id, line: 'q0', tag: 'wall', note: '', at: 1793880000000, traces: [{ pts: [100, 100, 100, 800], note: 'от угла 20 см' }] })) });
  await photos(page, ids);
  expect(await print(page, 'Акт скрытых работ')).toMatchObject({ frames: 4, ready: 4 });
});

test('в тёмной теме основания в отчёте печатаются чёрным по белому, как остальные таблицы', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, { lines });
  await print(page, 'Отчёт и спецификация');
  await expect(page.locator('.printdoc th', { hasText: /^Параметр$/ })).toBeAttached();
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const pale = await page.evaluate(() => {
    const own = [...document.querySelectorAll('.printdoc table')].find(x => x.querySelector('th')?.textContent === 'Параметр') as Element;
    return [...own.querySelectorAll('td')].filter(c => Math.max(...(getComputedStyle(c).color.match(/\d+/g) ?? []).slice(0, 3).map(Number)) > 100).map(c => c.textContent + ' ' + getComputedStyle(c).color);
  });
  expect(pale).toEqual([]);
});
