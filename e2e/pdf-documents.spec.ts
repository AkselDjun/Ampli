import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const SHOTS = process.env.PDF_SHOTS;

const read = async (data: Uint8Array): Promise<{ text: string; pages: number }> => {
  const d = await getDocument({ data, verbosity: 0 }).promise;
  const out: string[] = [];
  for (let i = 1; i <= d.numPages; i++) out.push((await (await d.getPage(i)).getTextContent()).items.map(x => ('str' in x ? x.str : '')).join(' '));
  return { text: out.join(' ').replace(/[\s\u00a0]+/g, ' '), pages: d.numPages };
};
const start = async (page: Page, share: boolean): Promise<void> => {
  await page.addInitScript(on => {
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-section-hint-estimate', '1');
    const w = window as unknown as { sent: { name: string; data: string }[] };
    w.sent = [];
    Object.defineProperty(navigator, 'canShare', { value: () => on, configurable: true });
    Object.defineProperty(navigator, 'share', {
      value: async (d: { files: File[] }) => {
        const b = new Uint8Array(await d.files[0].arrayBuffer());
        w.sent.push({ name: d.files[0].name, data: Array.from(b, c => String.fromCharCode(c)).join('') });
      }, configurable: true
    });
  }, share);
};
const grab = async (page: Page, touch: boolean, act: () => Promise<void>): Promise<Uint8Array> => {
  if (!touch) {
    const [d] = await Promise.all([page.waitForEvent('download'), act()]);
    return new Uint8Array(await readFile(await d.path()));
  }
  const was = await page.evaluate(() => (window as unknown as { sent: unknown[] }).sent.length);
  await act();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sent: unknown[] }).sent.length)).toBe(was + 1);
  return Uint8Array.from(await page.evaluate(() => (window as unknown as { sent: { data: string }[] }).sent.pop()!.data), c => c.charCodeAt(0));
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`тема ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });

    test('смета, акт и протокол уходят файлом с теми же суммами', async ({ page, hasTouch }) => {
      await start(page, hasTouch);
      const name = hasTouch ? 'Отправить PDF' : 'Скачать PDF';
      await page.goto('/#estimate');
      const r = page.getByRole('dialog', { name: 'Смета' });
      await r.getByRole('button', { name: 'Показать ориентировочные цены' }).click();
      const est = await read(await grab(page, hasTouch, () => r.getByRole('button', { name }).click()));
      const total = (await r.locator('.est-ks').innerText()).replace(/[\s\u00a0\u202f]+/g, ' ').match(/Итого (\d[\d ]*,\d\d)/i)![1];
      expect(est.text).toContain('Итого: работы и материалы ' + total);
      expect(est.text).toContain('ВВГнг(А)-LS 3×2,5');
      expect(est.pages).toBeGreaterThan(1);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${scheme}-estimate.png` });
      expect((await new AxeBuilder({ page }).include('.sheet-foot').analyze()).violations.map(v => v.id)).toEqual([]);

      await page.goto('/#work/docs');
      const w = page.getByRole('dialog', { name: 'Приёмка' });
      const doc = async (item: string) => {
        await w.getByRole('button', { name }).click();
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${scheme}-work.png` });
        return read(await grab(page, hasTouch, () => page.getByRole('menuitem', { name: item }).click()));
      };
      const act = await doc('Акт сдачи-приёмки');
      expect(act.text).toContain('Акт сдачи-приёмки выполненных работ');
      expect(act.text).toContain('на сумму ' + total + ' BYN');
      const proto = await doc('Протокол замеров');
      expect(proto.text).toContain('Петля, Ом');
      expect(proto.text).toContain('Свет: комнаты');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  });
}
