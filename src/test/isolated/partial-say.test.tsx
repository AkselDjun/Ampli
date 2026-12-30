import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../core/flags', async real => ({ ...await real<object>(), PWA_ENABLED: false }));
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';
import { startPart } from '../../core/partedit';
import type { Part } from '../../core/partdata';
import { KEY } from '../../store/storage';
import { currentToast, dismissToast } from '../../ui/toast';
import { click, toastText, wide } from '../ui/util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 20000 });
beforeEach(() => { dismissToast(); wide(true); });

const part = (): Part => {
  const s = stored();
  return s.list.find(x => x.id === s.cur)?.part as Part;
};
const open = async () => {
  const p = newProject({ ...blank(), part: startPart({ scen: 'room', room: 'Кухня' }) }, 'Кухня');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  render(<App />);
  return waitFor(() => screen.getByLabelText<HTMLTextAreaElement>('Записать фразой'), { timeout: 5000 });
};
const say = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const cards = () => within(screen.getByRole('list', { name: 'Что записать' })).getAllByRole('listitem');
const sockets = (act: string): number => part().points.filter(q => q.k === 's' && q.act === act).reduce((s, q) => s + q.n, 0);

it('фраза становится карточками и попадает в проект только по кнопке', async () => {
  const box = await open();
  say(box, 'добавить три розетки, духовку 3 кВт. Искрит выключатель');
  expect(cards().map(x => x.textContent)).toEqual([expect.stringContaining('3 розетки'), expect.stringContaining('Духовой шкаф'), expect.stringContaining('Искрит выключатель')]);
  expect(part().points.some(q => q.act === 'new')).toBe(false);
  click(document.body, 'Записать 3');
  expect(sockets('new')).toBe(3);
  expect(part().lines.find(l => l.name === 'Духовой шкаф')?.apps[0].w).toBe(3000);
  expect(part().todo?.[0].text).toBe('Искрит выключатель');
  expect(box.value).toBe('');
  expect(document.activeElement).toBe(box);
  expect(toastText()).toContain('Записано: 3');
  act(() => { currentToast()?.run?.(); });
  expect(sockets('new')).toBe(0);
  expect(part().todo).toBeUndefined();
});

it('число и статус правятся в карточке, лишнее убирается', async () => {
  say(await open(), 'добавить две розетки, выключатель');
  click(cards()[0], 'Розетки: больше');
  click(cards()[0], /Розетки, статус: Новое/);
  fireEvent.click(await screen.findByRole('menuitem', { name: /Замена/ }));
  click(cards()[1], /Не записывать/);
  expect(cards()).toHaveLength(1);
  click(document.body, 'Записать 1');
  expect(sockets('swap')).toBe(3);
  expect(part().points.some(q => q.k === 'w' && q.act === 'new')).toBe(false);
});

it('типовая мощность и неразобранные слова названы прямо', async () => {
  say(await open(), 'поставить бойлер возле окна');
  expect(cards()[0]).toHaveTextContent('типовая мощность');
  expect(cards()[0]).toHaveTextContent('Не разобрали: «возле окна»');
});

it('правка текста убирает старые поправки к карточкам', async () => {
  const box = await open();
  say(box, 'добавить две розетки');
  click(cards()[0], 'Розетки: больше');
  say(box, 'добавить пять розеток');
  expect(cards()[0]).toHaveTextContent('5 розеток');
});

it('фраза не теряется при переходе в «Щиток»', async () => {
  const box = await open();
  say(box, 'стоят три автомата 16');
  click(screen.getByRole('navigation', { name: 'Разделы' }), 'Щиток');
  expect(cards()[0]).toHaveTextContent('3 × Автомат');
  click(document.body, 'Записать 1');
  expect(part().devs.filter(d => d.In === 16)).toHaveLength(3);
});
