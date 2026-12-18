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
    render(<PanelDash a={calc(3500)} sel={null} onOpen={vi.fn()} onNet={vi.fn()} onBalance={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Табло щитка' })).toBeInTheDocument();
    expect(document.querySelector('.pd-hint')?.textContent).toMatch(/^Нажмите на автомат на рейке/);
    expect(document.querySelector('.pd-f')).toBeNull();
  });

  it('shows the breaker, cable, load and phase of the selected group and opens it', async () => {
    const { PanelDash } = await import('../../ui/PanelDash');
    const ls = [mkLine('Плита', 'power', 5, [['x', 7000, 1]]), mkLine('', 'socket', 10, [['Чайник', 2000, 1]])];
    ls[0].phase = 'L2';
    const a = calcAll(ls, { ...defaultCfg(), supply: 3, alloc: 15 });
    const onOpen = vi.fn();
    const onBalance = vi.fn();
    const { unmount } = render(<PanelDash a={a} sel={ls[0].id} onOpen={onOpen} onNet={vi.fn()} onBalance={onBalance} />);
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
    render(<PanelDash a={a} sel={ls[1].id} onOpen={onOpen} onNet={vi.fn()} onBalance={vi.fn()} />);
    expect(document.querySelector('.pd-name')?.textContent).toBe('Без названия');
    expect(document.querySelector('.pd-g .pd-dial.ok')).not.toBeNull();
  });

  it('opens the network settings from the power cell', async () => {
    const { PanelDash } = await import('../../ui/PanelDash');
    const onNet = vi.fn();
    render(<PanelDash a={calc(3500)} sel={null} onOpen={vi.fn()} onNet={onNet} onBalance={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Изменить выделенную мощность/ }));
    expect(onNet).toHaveBeenCalledTimes(1);
  });
});
