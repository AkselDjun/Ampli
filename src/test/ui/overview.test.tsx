import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SumBox } from '../../ui/Overview';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

const calc = (w: number, alloc = 15) => calcAll([mkLine('Плита', 'power', 5, [['x', w, 1]]), mkLine('Розетки', 'socket', 90, [['Обогреватель', 3000, 1]])], { ...defaultCfg(), alloc });

describe('overview boxes', () => {
  it('sums up the project and opens the network settings from the allocation meter', () => {
    const onNet = vi.fn();
    render(<SumBox a={calc(3500)} onNet={onNet} />);
    expect(screen.getByRole('heading', { name: 'Итоги' })).toBeInTheDocument();
    expect(document.querySelector('.kvs')?.textContent).toContain('Вводной автомат');
    fireEvent.click(screen.getByRole('button', { name: /Изменить выделенную мощность/ }));
    expect(onNet).toHaveBeenCalledTimes(1);
  });
});

describe('panel display on the panel tab', () => {
  it('asks to pick a device until a group is selected', async () => {
    const { PanelDash } = await import('../../ui/PanelDash');
    render(<PanelDash a={calc(3500)} at={-1} onAt={vi.fn()} onOpen={vi.fn()} onFeed={vi.fn()} onBalance={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Табло щитка' })).toBeInTheDocument();
    expect(document.querySelector('.pd-hint')?.textContent).toMatch(/^Нажмите на аппарат/);
    expect(document.querySelector('.pd-f')).toBeNull();
  });

  it('shows the breaker, cable, load and phase of the selected group and opens it', async () => {
    const { PanelDash } = await import('../../ui/PanelDash');
    const ls = [mkLine('Плита', 'power', 5, [['x', 7000, 1]]), mkLine('', 'socket', 10, [['Чайник', 2000, 1]])];
    ls[0].phase = 'L2';
    const a = calcAll(ls, { ...defaultCfg(), supply: 3, alloc: 15 });
    const onOpen = vi.fn();
    const onBalance = vi.fn();
    const { unmount } = render(<PanelDash a={a} at={a.devs.findIndex(d => d.lid === ls[0].id)} onAt={vi.fn()} onOpen={onOpen} onFeed={vi.fn()} onBalance={onBalance} />);
    const box = document.querySelector('.pd-g') as HTMLElement;
    expect(box.querySelector('.pd-no')?.textContent).toBe('01');
    expect(box.querySelector('.pd-name')?.textContent).toBe('Плита');
    const kv = Array.from(box.querySelectorAll('dt')).map(d => d.textContent);
    expect(kv).toEqual(expect.arrayContaining(['Автомат', 'Кабель', 'Ток', 'Потеря U', 'Фаза']));
    expect(box.querySelector('.pd-dial.warn, .pd-dial.bad')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Открыть группу' }));
    expect(onOpen).toHaveBeenCalledWith(ls[0].id);
    fireEvent.click(screen.getByRole('button', { name: 'Выровнять' }));
    expect(onBalance).toHaveBeenCalledTimes(1);
    unmount();
    render(<PanelDash a={a} at={a.devs.findIndex(d => d.lid === ls[1].id)} onAt={vi.fn()} onOpen={onOpen} onFeed={vi.fn()} onBalance={vi.fn()} />);
    expect(document.querySelector('.pd-name')?.textContent).toBe('Без названия');
    expect(document.querySelector('.pd-g .pd-dial.ok')).not.toBeNull();
  });

  it('leaves the project totals to the home screen and shows the feed of a subpanel', async () => {
    const { PanelDash } = await import('../../ui/PanelDash');
    const { unmount } = render(<PanelDash a={calc(3500)} at={-1} onAt={vi.fn()} onOpen={vi.fn()} onFeed={vi.fn()} onBalance={vi.fn()} />);
    expect(document.querySelectorAll('.pd-c')).toHaveLength(1);
    unmount();
    const feed = { ...mkLine('Баня', 'power', 20, []), id: 'bath', feed: {} };
    const sauna = { ...mkLine('Печь', 'power', 5, [['Печь', 3000, 1]]), board: 'bath' };
    const sub = calcAll([mkLine('Плита', 'power', 5, [['x', 3500, 1]]), feed, sauna], defaultCfg()).subs?.[0] as { a: ReturnType<typeof calcAll> };
    const onFeed = vi.fn();
    render(<PanelDash a={sub.a} at={-1} onAt={vi.fn()} onOpen={vi.fn()} onFeed={onFeed} onBalance={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Открыть питание подщитка/ }));
    expect(onFeed).toHaveBeenCalledTimes(1);
  });
});
