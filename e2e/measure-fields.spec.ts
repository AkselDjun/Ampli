import { expect, test } from '@playwright/test';

test('shows the norm in the label and keeps the field empty and editable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/');
  await expect(page.locator('.rows .row').first()).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Найти действие или группу' }).fill('Замеры на щитке');
  await page.keyboard.press('Enter');
  const form = page.locator('[role="dialog"]:visible .pm').last();
  await expect(form).toBeVisible();
  const input = form.locator('.pm-in input').first();
  await expect(input).not.toHaveAttribute('placeholder', /.+/);
  await expect(form.locator('.pm-in .lbl').first()).toContainText(/ · (до|от) /);
  const norm = form.locator('.pm-norm').first();
  await expect(norm).toBeHidden();
  const look = await input.evaluate(el => {
    const field = getComputedStyle(document.documentElement).getPropertyValue('--field').trim();
    const probe = document.createElement('div');
    probe.style.background = field;
    document.body.append(probe);
    const want = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { bg: getComputedStyle(el).backgroundColor, want };
  });
  expect(look.bg).toBe(look.want);
  await input.fill('0,5');
  await expect(norm).toBeVisible();
});

test('поля замеров одного ряда стоят на одной линии, даже если подпись соседнего поля переносится', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ampli-onboarding-v1', 'done'));
  await page.goto('/#panel/meas');
  const form = page.locator('.pm').last();
  await expect(form).toBeVisible();
  await form.getByLabel(/Изоляция, МОм$/).fill('120');
  const tops = await form.locator('.pm-in input').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[1]);
  expect(tops[2]).toBe(tops[3]);
});
