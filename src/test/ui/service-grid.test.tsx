import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { dlg, toolsGo } from './util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 60000 });

describe('поиск неисправности и подключение к сети', () => {
  it('записывает результат проверки группы и показывает вывод', async () => {
    render(<App />);
    toolsGo('Поиск неисправности');
    const d = dlg('Поиск неисправности');
    const list = within(d).getByRole('list', { name: 'Группы щитка' });
    const seg = within(list).getAllByRole('radiogroup')[0];
    fireEvent.click(within(seg).getByRole('radio', { name: 'Отключает без приборов' }));
    expect(stored().list.find(p => p.id === stored().cur)?.call?.sym).toBe('rcd');
    expect(d.textContent).toContain('Отключает без приборов');
    expect(within(d).getByRole('button', { name: 'Печать заключения' })).not.toBeDisabled();
  });

  it('просит включить «Частный дом» для квартиры', async () => {
    render(<App />);
    toolsGo('Подключение к сети');
    const d = dlg('Подключение к сети');
    expect(within(d).getByRole('button', { name: 'Включить «Частный дом»' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Шаги подключения' })).toBeTruthy();
  });
});

describe('печать вызова, обращения в РЭС и комплекта для надзора', () => {
  it('печатает документы частного дома с данными ТУ и нагрузкой', async () => {
    const { PrintDoc } = await import('../../ui/PrintDoc');
    const { calcAll } = await import('../../core/calc');
    const { houseSample } = await import('../../core/houseSample');
    const p = houseSample();
    const a = calcAll(p.lines, p.cfg);
    const call = { sym: 'rcd' as const, date: '2026-12-20', lines: { [p.lines[0].id]: { m: 'trip' as const, ins: '0.2' } }, causes: ['wet'], done: 'Просушили коробку' };
    const { container, unmount } = render(<><PrintDoc p={{ ...p, call }} a={a} mode="call" /><PrintDoc p={p} a={a} mode="res" /><PrintDoc p={p} a={a} mode="gegn" /></>);
    const text = container.textContent ?? '';
    expect(text).toContain('Заключение по вызову');
    expect(text).toContain('Отключает без приборов');
    expect(text).toContain('Влага в коробке');
    expect(text).toContain('Просушили коробку');
    expect(text).toContain('Обращение о выдаче технических условий');
    expect(text).toContain('Минский РЭС');
    expect(text).toContain('трёхфазная, 400 В');
    expect(text).toContain('№ 15-2/318');
    expect(text).toContain('Перечень электроприёмников по группам');
    unmount();
  });
});

describe('печать без заполненных данных', () => {
  it('оставляет места для ручного заполнения в квартире без вызова и ТУ', async () => {
    const { PrintDoc } = await import('../../ui/PrintDoc');
    const { calcAll } = await import('../../core/calc');
    const { sampleProject } = await import('../../core/project');
    const p = { ...sampleProject(), client: '', address: '' };
    const a = calcAll(p.lines, p.cfg);
    const { container, unmount } = render(<><PrintDoc p={{ ...p, call: { sym: 'off' } }} a={a} mode="call" /><PrintDoc p={p} a={a} mode="res" /><PrintDoc p={p} a={a} mode="gegn" /></>);
    const text = container.textContent ?? '';
    expect(text).toContain('Причина не установлена');
    expect(text).toContain('не проверена');
    expect(text).toContain('однофазная, 230 В');
    expect(text).toContain('№ ________');
    expect(text).toContain('TN-C-S');
    expect(text).toContain('Категория по надёжности');
    unmount();
  });
});

describe('текст заявки для магазина', () => {
  it('копирует список позиций, а без буфера обмена показывает текст в уведомлении', async () => {
    const { waitFor } = await import('@testing-library/react');
    const { click, toastText } = await import('./util');
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Смета/);
    click(dlg('Смета'), 'Где купить');
    const d = dlg('Где купить');
    fireEvent.click(within(d).getByRole('button', { name: 'Текст заявки' }));
    await waitFor(() => expect(toastText()).toContain('Заявка скопирована'));
    expect(String((write.mock.calls[0] as unknown[])[0])).toContain('Прошу собрать заказ');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('нет доступа')) }, configurable: true });
    fireEvent.click(within(d).getByRole('button', { name: 'Текст заявки' }));
    await waitFor(() => expect(toastText()).toContain('Прошу собрать заказ'));
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  });
});
