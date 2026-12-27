import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { Sheet } from '../../ui/common';
import { Button } from '../../ui/kit';
import { MeasBoard } from '../../ui/MeasBoard';
import { TierCards } from '../../ui/Tiers';
import { calcAll } from '../../core/calc';
import { tierEstimates } from '../../core/tiers';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { KEY } from '../../store/storage';
import type { Line } from '../../core/types';
import { currentToast, toast, toastLife } from '../../ui/toast';
import { stored } from '../stored';
import { toastText, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const light = () => mkLine('Свет', 'light', 10, [['Люстра', 100, 1]]);
const boot = (ls: Line[]) => {
  const p = newProject({ cfg: defaultCfg(), lines: ls, sample: false }, 'Объект');
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
};
const tabDot = () => document.querySelector('nav.tabs .tab-dot');

describe('кнопка с ожиданием', () => {
  it('не нажимается повторно и остаётся в фокусе', () => {
    const run = vi.fn();
    const { rerender } = render(<Button onClick={run}>Сохранить</Button>);
    const b = screen.getByRole('button', { name: 'Сохранить' });
    b.focus();
    fireEvent.click(b);
    rerender(<Button busy onClick={run}>Сохранить</Button>);
    fireEvent.click(b);
    expect(run).toHaveBeenCalledTimes(1);
    expect(b).toHaveAttribute('aria-busy', 'true');
    expect(document.activeElement).toBe(b);
  });
});

describe('уведомления', () => {
  it('с кнопкой живут не меньше 10 секунд', () => {
    act(() => toast('Фото удалено', { label: 'Вернуть', run: () => undefined }));
    expect(toastLife(currentToast()!)).toBeGreaterThanOrEqual(10_000);
  });
});

describe('окно внутри окна', () => {
  it('выводится поверх страницы, а не внутри её панели', () => {
    render(<Sheet open kind="page" title="Приёмка" onClose={() => undefined}><Sheet open kind="dialog" title="Подпись заказчика" onClose={() => undefined}>Поле</Sheet></Sheet>);
    const inner = screen.getByRole('dialog', { name: 'Подпись заказчика' });
    expect(inner.parentElement?.closest('.sheet-panel')).toBeNull();
  });

  it('окно из окна открывается рабочим, даже если было на странице до этого', () => {
    const app = document.createElement('div');
    app.id = 'app';
    document.body.append(app);
    const shut = () => undefined;
    const view = (outer: boolean, inner: boolean) => <Sheet open={outer} kind="screen" title="Где купить" onClose={shut}><Sheet open={inner} kind="dialog" title="Удалить заявку?" onClose={shut}>Текст</Sheet></Sheet>;
    const r = render(view(false, false), { container: app });
    r.rerender(view(true, false));
    r.rerender(view(true, true));
    expect(screen.getByRole('dialog', { name: 'Удалить заявку?' }).closest('[inert]')).toBeNull();
    r.unmount();
    app.remove();
  });
});

describe('повреждённые короткие ссылки', () => {
  it.each(['#v=abc', '#b=abc', '#z=abc', '#t=abc'])('%s объясняет, что делать', async hash => {
    wide(true);
    boot([light()]);
    window.history.replaceState(null, '', hash);
    render(<App />);
    await waitFor(() => expect(toastText()).toContain('Ссылка повреждена или обрезана'));
    expect(window.location.hash).toBe('');
  });
});

describe('точка на вкладке «Группы»', () => {
  it('красная только при нарушении, жёлтая при замечании', () => {
    wide(true);
    boot([mkLine('Плита', 'power', 5, [['Плита', 20000, 1]])]);
    const r = render(<App />);
    expect(tabDot()?.textContent).toContain('есть нарушения');
    expect(tabDot()?.classList.contains('warn')).toBe(false);
    r.unmount();
    boot([light()]);
    render(<App />);
    expect(tabDot()).toBeNull();
  });
});

describe('карточка замеров', () => {
  it('закрывается крестиком и открывается нажатием на аппарат', () => {
    render(<MeasBoard open a={calcAll([light()], defaultCfg())} dispatch={vi.fn()} />);
    const card = () => document.querySelector('.pm');
    expect(card()?.classList.contains('shut')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Скрыть замеры группы' }));
    expect(card()?.classList.contains('shut')).toBe(true);
    const dev = document.querySelector('button.pmb-dev') as HTMLElement;
    expect(document.activeElement).toBe(dev);
    fireEvent.click(dev);
    expect(card()?.classList.contains('shut')).toBe(false);
  });
});

describe('варианты сметы без цен', () => {
  it('не показывают 0,00 BYN', () => {
    const p = newProject({ cfg: defaultCfg(), lines: [light()], sample: false }, 'Т');
    const list = tierEstimates(p, {}, {}, [0, 0, 0]);
    render(<TierCards list={list} cur="base" onPick={() => undefined} name="t" />);
    expect(screen.getAllByText('Цены не заданы')).toHaveLength(list.length);
    expect(document.body.textContent).not.toContain('0,00');
  });
});

describe('удаление с возвратом', () => {
  it('возвращает точку слаботочки на прежнее место', () => {
    wide(true);
    boot([light()]);
    render(<App />);
    fireEvent.click(within(document.getElementById('groups') as HTMLElement).getAllByRole('button', { name: /Добавить группу/ })[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Слаботочка' }));
    const d = screen.getByRole('dialog', { name: 'Слаботочка' });
    for (const k of ['+ Интернет', '+ ТВ', '+ Камера']) fireEvent.click(within(d).getByRole('button', { name: k }));
    const was = stored().list[0].weak.pts;
    fireEvent.click(within(d).getAllByRole('button', { name: 'Удалить точку' })[1]);
    expect(stored().list[0].weak.pts).toHaveLength(2);
    act(() => currentToast()?.run?.());
    expect(stored().list[0].weak.pts).toEqual(was);
  });
});
