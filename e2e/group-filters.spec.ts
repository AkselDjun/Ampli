import { expect, test, type Page } from '@playwright/test';
import { calcAll } from '../src/core/calc';
import { newProject } from '../src/core/project';
import { snapshot } from '../src/core/sent';
import { sample } from '../src/core/templates';

const manyFilters = () => {
  const base = newProject({ ...sample(), sample: false }, 'Много фильтров');
  const sent = snapshot(calcAll(base.lines, base.cfg).rows, Date.now());
  const lines = base.lines.map((l, i) => ({
    ...l,
    lenTyp: true,
    ...(i < 3 ? { len: Number(l.len) + 4 } : {}),
    ...(i === 1 ? { notes: [{ id: 'n1', t: 'Уточнить место розетки', at: Date.now() }] } : {}),
    ...(i === 2 ? { dev: { In: 6 } } : {}),
    ...(l.prot === 'rcbo' ? { dev: { rt: 'AC' as const } } : {}),
    ...(i === 4 ? { len: 95 } : {})
  }));
  return { cur: base.id, list: [{ ...base, lines, sent, stage: 1 }] };
};

const usual = () => {
  const base = newProject({ ...sample(), sample: false }, 'Обычный проект');
  return { cur: base.id, list: [{ ...base, lines: base.lines.map(l => ({ ...l, lenTyp: true })) }] };
};

const open = async (page: Page, data: object = manyFilters()) => {
  await page.addInitScript(d => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-v1', JSON.stringify(d));
  }, data);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Группа \d+/ }).first()).toBeVisible();
};

const filters = (page: Page) => page.getByRole('group', { name: 'Показать только' }).getByRole('button');

const cutOff = (page: Page) => page.locator('.list-head').evaluate(head => {
  const h = head.getBoundingClientRect();
  const seen = Array.from(head.querySelectorAll<HTMLElement>('.qf,.room-dd,.ltb-sort,.add-b')).filter(e => e.getClientRects().length);
  const at = seen.map(e => ({ t: e.textContent, r: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth + 1 }));
  const out = at.filter(x => x.wide || x.r.left < h.left || x.r.right > h.right || x.r.bottom > h.bottom + 1);
  const over = at.filter((x, i) => at.some((y, k) => k > i && x.r.left < y.r.right - 1 && y.r.left < x.r.right - 1 && x.r.top < y.r.bottom - 1 && y.r.top < x.r.bottom - 1));
  return { out: out.map(x => x.t), over: over.map(x => x.t) };
});

const lines = (page: Page) => filters(page).evaluateAll(els => new Set(els.map(e => Math.round(e.getBoundingClientRect().top))).size);

for (const [width, height] of [[320, 640], [390, 844], [820, 1180], [1024, 768], [1200, 760], [1440, 900], [1920, 1080]]) {
  test(`все фильтры списка групп видны целиком на ${width} px`, async ({ page, isMobile }) => {
    test.skip(isMobile !== width < 500, 'ширина другого профиля');
    await page.setViewportSize({ width, height });
    await open(page);
    await expect(filters(page)).toHaveText([/^Нарушения/, /^Советы/, width < 500 ? /^Ещё2$/ : /^Ещё4$/]);
    await expect.poll(() => cutOff(page)).toEqual({ out: [], over: [] });
    expect(await lines(page)).toBeLessThanOrEqual(2);
    await filters(page).last().click();
    await page.getByRole('menuitem', { name: 'Заметки' }).click();
    await expect(filters(page)).toHaveText([/^Нарушения/, /^Заметки/, /^Ещё/]);
    await expect(filters(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: /^Группа \d+/ })).toHaveCount(1);
    await expect.poll(() => cutOff(page)).toEqual({ out: [], over: [] });
    await filters(page).nth(1).click();
    await expect(filters(page).nth(1)).toHaveAttribute('aria-pressed', 'false');
    await expect(filters(page).nth(1)).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const width of [1200, 1440, 1920]) {
  test(`загрузка и типовая длина занимают не больше двух строк на ${width} px`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'чип загрузки есть только на компьютере и планшете');
    await page.setViewportSize({ width, height: 900 });
    await open(page, usual());
    await expect(filters(page)).toHaveText([/^Загрузка > 90 %/, /^Длина типовая/]);
    await expect.poll(() => cutOff(page)).toEqual({ out: [], over: [] });
    expect((await page.locator('.list-head').boundingBox())!.height).toBeLessThan(140);
  });
}
