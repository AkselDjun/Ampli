import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

type Pt = [number, number];
const WALL = { w: 3600, h: 2700 };
const DOOR = { x: 1300, w: 800, h: 2000 };
const RUN: Pt[] = [[3200, 2300], [600, 2300], [600, 900]];

async function wallPhoto(page: Page) {
  const at = ([x, y]: Pt) => `left:${x / 4}px;top:${(WALL.h - y) / 4}px`;
  const marks: Pt[] = [[DOOR.x, DOOR.h], [DOOR.x + DOOR.w, DOOR.h], [DOOR.x + DOOR.w, 0], [DOOR.x, 0], ...RUN];
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.setContent(`<body style="margin:0;background:#8a8f94;height:900px;display:grid;place-items:center;perspective:1500px;overflow:hidden">
    <div id="wall" style="position:relative;width:${WALL.w / 4}px;height:${WALL.h / 4}px;background:repeating-linear-gradient(#c9c2b6 0 28px,#b9b1a4 28px 30px);transform:rotateY(18deg) rotateX(4deg)">
      <div style="position:absolute;left:${DOOR.x / 4}px;bottom:0;width:${DOOR.w / 4}px;height:${DOOR.h / 4}px;background:#3c4248"></div>
      <div style="position:absolute;left:150px;top:98px;width:650px;height:4px;background:#222"></div>
      <div style="position:absolute;left:148px;top:98px;width:4px;height:352px;background:#222"></div>
      ${marks.map(m => `<i class="m" style="position:absolute;width:0;height:0;${at(m)}"></i>`).join('')}
    </div></body>`);
  const pts = await page.locator('.m').evaluateAll(els => els.map(e => {
    const b = e.getBoundingClientRect();
    return [b.left / 1200, b.top / 900];
  }));
  return { buffer: await page.screenshot({ scale: 'css' }), door: pts.slice(0, 4) as Pt[], run: pts.slice(4) as Pt[] };
}

test('measures a cable run on a slanted wall photo by a door of known size', async ({ page, context }) => {
  const studio = await context.newPage();
  const shot = await wallPhoto(studio);
  await studio.close();

  await page.addInitScript(() => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '6');
  });
  await page.goto('/');
  await page.locator('.rows .row').first().click();
  const fold = page.getByRole('button', { name: /Замеры и фото/ });
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  await page.getByRole('radio', { name: 'Стена' }).check();
  await page.getByTestId('photo-input-line').setInputFiles({ name: 'wall.png', mimeType: 'image/png', buffer: shot.buffer });
  await page.getByRole('button', { name: 'Разметить трассы' }).click();

  const sheet = page.getByRole('dialog', { name: 'Разметка трасс' });
  const wall = sheet.getByRole('img', { name: /Фото стены/ });
  const mark = async (p: Pt) => {
    await wall.scrollIntoViewIfNeeded();
    const box = (await wall.boundingBox())!;
    await page.mouse.click(box.x + box.width * p[0], box.y + box.height * p[1]);
  };
  await sheet.getByRole('radio', { name: 'Эталон' }).check();
  for (const p of shot.door) await mark(p);
  await sheet.getByLabel('Ширина, см').fill('80');
  await sheet.getByLabel('Высота, см').fill('200');
  await sheet.getByLabel('От пола до низа, см').fill('0');
  await sheet.getByLabel('От левого угла стены, см').fill('130');
  await expect(sheet.getByRole('status')).toContainText('Эталон готов');
  await sheet.getByRole('radio', { name: 'Трассы' }).check();
  for (const p of shot.run) await mark(p);

  const dims = sheet.locator('.tr-dims li');
  await expect(dims).toHaveCount(2);
  const read = async (i: number, re: RegExp) => Number((re.exec(await dims.nth(i).innerText()) ?? [])[1]?.replace(',', '.'));
  expect(Math.abs(await read(0, /от пола (\d,\d\d) м/) - 2.3)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(await read(1, /от левого угла стены (\d,\d\d) м/) - 0.6)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(await read(1, /по вертикали (\d,\d\d) м/) - 1.4)).toBeLessThanOrEqual(0.05);

  await sheet.getByRole('button', { name: 'Сохранить' }).click();
  await page.getByRole('button', { name: 'Трассы: 1' }).click();
  await expect(sheet.locator('.tr-dims li')).toHaveCount(2);
});
