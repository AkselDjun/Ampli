import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { dlg, netCard, openNetwork, toolsGo } from './util';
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

  it('открывает подключение частного дома из «Параметров сети», у квартиры его нет', () => {
    render(<App />);
    openNetwork();
    const net = netCard();
    expect(within(net).queryByRole('button', { name: /^Подключение к сети/ })).toBeNull();
    fireEvent.click(within(net).getByRole('radio', { name: 'Дом' }));
    fireEvent.click(within(net).getByRole('button', { name: /^Подключение к сети/ }));
    expect(within(screen.getByRole('region', { name: 'Подключение к сети' })).getByRole('list', { name: 'Шаги подключения' })).toBeTruthy();
  });

  it('просит включить «Частный дом» для квартиры', async () => {
    const { GridCard } = await import('../../ui/GridCard');
    const { calcAll } = await import('../../core/calc');
    const { sampleProject } = await import('../../core/project');
    const p = sampleProject();
    render(<GridCard onClose={() => undefined} p={p} a={calcAll(p.lines, p.cfg)} dispatch={() => undefined} onPrint={() => undefined} onNet={() => undefined} />);
    const d = screen.getByRole('region', { name: 'Подключение к сети' });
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
    fireEvent.click(within(d).getByRole('button', { name: 'Скопировать заявку' }));
    await waitFor(() => expect(toastText()).toContain('Заявка скопирована'));
    expect(String((write.mock.calls[0] as unknown[])[0])).toContain('Прошу собрать заказ');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('нет доступа')) }, configurable: true });
    fireEvent.click(within(d).getByRole('button', { name: 'Скопировать заявку' }));
    await waitFor(() => expect(toastText()).toContain('Прошу собрать заказ'));
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  });
});

describe('печать: другие сочетания данных', () => {
  it('показывает прибор, зону, существующий щиток, провалы замеров и ТУ без даты', async () => {
    const { PrintDoc } = await import('../../ui/PrintDoc');
    const { calcAll } = await import('../../core/calc');
    const { houseSample } = await import('../../core/houseSample');
    const { sampleProject } = await import('../../core/project');
    const h = houseSample();
    const bad = { ...h, cfg: { ...h.cfg, haveBox: 'on', haveIn: 'on' }, grid: { tuNo: '7' }, lines: h.lines.map((l, i) => i === 0 ? { ...l, meas: { ...(l.meas ?? {}), zs: '9' } } : i === 1 ? { ...l, meas: {} } : l) };
    const s = sampleProject();
    const call = { sym: 'rcd' as const, lines: { [s.lines[0].id]: { m: 'app' as const, app: 'Утюг', leak: '25' }, [s.lines[1].id]: { m: 'hold' as const, ins: '300' } } };
    const { container, unmount } = render(<>
      <PrintDoc p={bad} a={calcAll(bad.lines, bad.cfg)} mode="gegn" />
      <PrintDoc p={bad} a={calcAll(bad.lines, bad.cfg)} mode="res" />
      <PrintDoc p={{ ...s, call }} a={calcAll(s.lines, s.cfg)} mode="call" />
      <PrintDoc p={{ ...s, grid: { res: 'Гомельский РЭС', cat: 'II', tuKw: '10.5', tuDate: '2026-10-01' } }} a={calcAll(s.lines, s.cfg)} mode="gegn" />
    </>);
    const text = container.textContent ?? '';
    expect(text).toContain('Корпус щитка существующий');
    expect(text).toContain('Вводной автомат существующий');
    expect(text).toContain('№ 7');
    expect(text).toContain('без замеров');
    expect(text).toContain('Утюг');
    expect(text).toContain('Замечания по проверке');
    expect(text).toContain('Обращение: Отключается УЗО или дифавтомат');
    expect(text).toContain('10,5 кВт');
    expect(text).toContain('II');
    unmount();
  });
});
