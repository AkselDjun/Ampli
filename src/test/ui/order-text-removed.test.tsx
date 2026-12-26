import { expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import { buildSpec } from '../../core/spec';
import { ShopSheet } from '../../ui/ShopSheet';

vi.setConfig({ testTimeout: 60000 });

it('позиция, которую заказчик убрал из сметы, не попадает в «Текст заявки» магазину', async () => {
  const src = houseSample();
  const calc = calcAll(src.lines, src.cfg, src);
  const mat = buildSpec(calc).find(x => /^Нагревательный мат/.test(x.name))!.name;
  const p = { ...src, deal: { ...src.deal!, drop: [mat] } };
  const a = calcAll(p.lines, p.cfg, p);
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<ShopSheet open onClose={() => undefined} p={p} a={a} dispatch={() => undefined} tab="buy" onTab={() => undefined} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Текст заявки' })); });
  const text = writeText.mock.calls[0][0];
  expect(text).toContain('Прошу собрать заказ');
  expect(text.split('\n').filter(x => x.includes(mat))).toEqual([]);
});
