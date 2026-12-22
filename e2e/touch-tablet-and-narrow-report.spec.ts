import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const ready = async (page: Page, hash = '') => {
  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '9');
    for (const c of ['calc', 'build', 'docs']) localStorage.setItem('ampli-chapter-hint-' + c, '1');
  });
  await page.goto('/' + hash);
};

const size = async (l: Locator) => {
  await expect(l).toBeVisible();
  const b = (await l.boundingBox())!;
  return { w: Math.round(b.width), h: Math.round(b.height) };
};

test.describe('планшет 820 × 1180 с сенсорным экраном', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test('кнопки шапки и списка групп не меньше 44 px', async ({ page, isMobile }) => {
    test.skip(isMobile, 'планшет');
    await ready(page);
    const targets = [
      page.getByRole('button', { name: /^Проект: / }),
      page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: /^(Инструменты|Ещё)/ }),
      page.getByRole('button', { name: /^Мои данные/ }),
      page.getByRole('button', { name: /^Порядок групп/ }),
      page.getByRole('button', { name: 'Добавить группу', exact: true })
    ];
    for (const t of targets) {
      const s = await size(t.first());
      expect(s.w).toBeGreaterThanOrEqual(44);
      expect(s.h).toBeGreaterThanOrEqual(44);
    }
  });

  test('вкладки графика нагрузки во вкладке «Расчёт» не меньше 44 px', async ({ page, isMobile }) => {
    test.skip(isMobile, 'планшет');
    await ready(page, '#work/calc');
    const tab = page.getByRole('group', { name: 'Что показать' }).getByRole('button', { name: 'Потеря U' });
    expect((await size(tab)).h).toBeGreaterThanOrEqual(44);
  });
});

test.describe('телефон 320 × 640', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('итоги расчёта во вкладке «Расчёт» помещаются в карточку, а кнопки подвала в одну строку', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'телефон');
    await ready(page, '#work/calc');
    const card = page.getByRole('region', { name: 'Итоги расчёта' });
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    for (const text of [/^Расчётная мощность$/, /^Ток ввода$/]) {
      const t = (await card.getByText(text).boundingBox())!;
      expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width);
    }
    const value = card.getByText(/^49,\d/);
    const v = (await value.boundingBox())!;
    expect(v.x + v.width).toBeLessThanOrEqual(box.x + box.width);
    const copy = page.getByRole('button', { name: 'Скопировать отчёт' });
    const print = page.getByRole('button', { name: 'Печать / PDF' });
    const c = await size(copy);
    const p = await size(print);
    expect(c.h).toBeLessThanOrEqual(52);
    expect(p.h).toBeLessThanOrEqual(52);
    expect(Math.abs((await copy.boundingBox())!.y - (await print.boundingBox())!.y)).toBeLessThan(2);
  });
});
