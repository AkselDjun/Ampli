import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { App } from '../../ui/App';
import { Sheet, TabPanel, Tabs } from '../../ui/common';
import { KEY } from '../../store/storage';
import { sampleProject } from '../../core/project';
import { click, dlg } from './util';

vi.setConfig({ testTimeout: 60000 });

const nav = () => document.querySelector('nav.tabs') as HTMLElement;
const visible = (d: HTMLElement) => Array.from(d.querySelectorAll<HTMLElement>('[role="tabpanel"]')).filter(x => !x.hidden).map(x => x.id);

function Demo() {
  const [t, setT] = useState('a');
  return (
    <Tabs scope="x" label="Демо" cur={t} onChange={setT} items={[{ id: 'a', label: 'Первая' }, { id: 'b', label: 'Вторая' }, { id: 'c', label: 'Третья' }]} />
  );
}

describe('Tabs', () => {
  it('marks the current tab, links it to its panel and moves with arrow keys', () => {
    render(<Demo />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(tabs.map(t => t.tabIndex)).toEqual([0, -1, -1]);
    expect(tabs[0].getAttribute('aria-controls')).toBe('x-tp-a');
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(screen.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement?.id).toBe('x-tab-b');
    fireEvent.keyDown(screen.getAllByRole('tab')[1], { key: 'ArrowLeft' });
    fireEvent.keyDown(screen.getAllByRole('tab')[0], { key: 'ArrowLeft' });
    expect(screen.getAllByRole('tab')[2].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getAllByRole('tab')[2], { key: 'Enter' });
    expect(screen.getAllByRole('tab')[2].getAttribute('aria-selected')).toBe('true');
  });
  it('keeps hidden panels mounted so entered values survive a tab switch', () => {
    render(
      <Sheet open onClose={() => undefined} title="Т" bar={<Demo />}>
        <TabPanel scope="x" id="a" cur="b"><input aria-label="поле" defaultValue="1" /></TabPanel>
        <TabPanel scope="x" id="b" cur="b">видно</TabPanel>
      </Sheet>
    );
    expect(visible(dlg('Т'))).toEqual(['x-tp-b']);
    expect(dlg('Т').querySelector('input')).toBeTruthy();
  });
  it('can show a compact sheet without a fixed height', () => {
    render(<Sheet open onClose={() => undefined} title="К" compact>x</Sheet>);
    expect(dlg('К').classList.contains('compact')).toBe(true);
  });
});

describe('sheets use tabs and one panel at a time', () => {
  const seed = () => {
    const p = sampleProject();
    localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
  };
  const cases: [string, string, string[]][] = [
    ['Щиток', 'Щиток', ['Состав', 'Сборка', 'Замеры 0/14']],
    ['Приёмка', 'Приёмка', ['Проверки', 'Документы', 'Схема А3', 'Расчёт']]
  ];
  cases.forEach(([opener, title, labels]) => {
    it(title + ' has tabs and shows only one panel', () => {
      seed();
      render(<App />);
      click(nav(), new RegExp(opener));
      const d = dlg(title);
      const tabs = within(d).getAllByRole('tab');
      expect(tabs.map(t => t.textContent?.slice(0, t.textContent.length - (t.querySelector('.tabbar-n')?.textContent?.length ?? 0)))).toEqual(labels);
      expect(visible(d)).toHaveLength(1);
      tabs.forEach(t => {
        fireEvent.click(t);
        expect(t.getAttribute('aria-selected')).toBe('true');
        expect(visible(d)).toHaveLength(1);
        expect(visible(d)[0]).toBe(t.getAttribute('aria-controls'));
      });
    });
  });
  it('estimate holds the spec table, acceptance holds the assumptions and the scheme', () => {
    seed();
    render(<App />);
    click(nav(), /Смета/);
    const d = dlg('Смета');
    expect(within(d).queryAllByRole('tab')).toEqual([]);
    expect(within(d).getByRole('button', { name: /Excel/ })).toBeTruthy();
    expect(within(d).getByRole('button', { name: 'Где купить' })).toBeTruthy();
    expect(d.querySelector('.spec-t tfoot')).toBeTruthy();
    click(nav(), /Приёмка/);
    const w = dlg('Приёмка');
    fireEvent.click(within(w).getByRole('tab', { name: 'Расчёт' }));
    expect(w.querySelector('#wk-tp-calc .assum')).toBeTruthy();
    fireEvent.click(within(w).getByRole('tab', { name: 'Схема А3' }));
    expect(w.querySelector('#wk-tp-scheme svg')).toBeTruthy();
  });
  it('acceptance checks hold the walk-through and the checklist behind one switch', () => {
    seed();
    render(<App />);
    click(nav(), /Приёмка/);
    const d = dlg('Приёмка');
    expect(within(d).getByRole('tab', { name: 'Проверки' }).getAttribute('aria-selected')).toBe('true');
    expect(within(d).getByRole('radio', { name: /^Чек-лист/ })).toBeChecked();
    expect(within(d).getByText('Готовность к сдаче')).toBeTruthy();
    fireEvent.click(within(d).getByRole('radio', { name: /^Обход/ }));
    expect(window.location.hash).toBe('#work/walk');
    expect(within(d).getByRole('tab', { name: 'Проверки' }).getAttribute('aria-selected')).toBe('true');
    expect(within(d).queryByText('Готовность к сдаче')).toBeNull();
  });
  it('projects are one page without tabs, Мои данные is one page without tabs', () => {
    seed();
    render(<App />);
    click(document.querySelector('.appbar') as HTMLElement, 'Проекты');
    const d = dlg('Проекты');
    expect(within(d).queryAllByRole('tab')).toEqual([]);
    click(d, 'Файл и примеры'); click(d, /\|Мои данные/);
    const l = dlg('Мои данные');
    expect(within(l).queryAllByRole('tab')).toEqual([]);
    expect(Array.from(l.querySelectorAll('.md-ni b')).map(b => b.textContent)).toEqual(['Исполнитель и реквизиты', 'Подпись, печать, логотип', 'Замеры и гарантия', 'Новые проекты', 'Цены и наценки', 'Шаблоны и магазины', 'Перенос и копия', 'Тема и версия']);
    expect(l.querySelector('.md-h')?.textContent).toBe('Исполнитель и реквизиты');
  });
  it('where to buy switches to the list after a price list is loaded', () => {
    seed();
    render(<App />);
    click(nav(), /Смета/);
    click(dlg('Смета'), 'Где купить');
    const d = dlg('Где купить');
    fireEvent.click(within(d).getByRole('tab', { name: 'Прайсы' }));
    expect(visible(d)).toEqual(['shop-tp-lists']);
    expect(within(d).getByRole('button', { name: 'Загрузить прайс' })).toBeTruthy();
  });
});
