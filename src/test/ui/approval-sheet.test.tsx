import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApprovalSheet } from '../../ui/ApprovalSheet';
import { signReply } from '../../core/signcode';
import { newProject } from '../../core/project';
import type { Approval, OrderReply } from '../../core/deal';
import type { Order } from '../../core/changes';
import type { Project } from '../../core/types';
import { sample } from '../demo';

const project = (patch: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира Ивановых'), ...patch });
const approval = (p: Project, patch: Partial<Approval> = {}): Approval => ({ ref: p.id, name: 'Квартира Ивановых', tier: 'safe', drop: [], total: 1250.5, at: 1_800_000_000_000, ...patch });
const answer = (p: Project, patch: Partial<OrderReply> = {}): OrderReply => ({ ref: p.id, name: 'Квартира Ивановых', n: 2, total: 1300, base: 1250, at: 1_800_000_000_000, ...patch });
const order = (patch: Partial<Order> = {}): Order => ({ n: 2, at: 1_800_000_000_000, items: ['Группа 01: длина 12 м вместо 10 м'], extras: [], base: 1250, total: 1300, ...patch }) as Order;
const nope = () => undefined;

describe('ответ заказчика по смете', () => {
  it('без кода в проекте сразу записывается, убранные позиции названы словами', () => {
    const p = project();
    const onApply = vi.fn();
    const a = approval(p, { drop: ['УЗИП', 'w:panel', 'w:unknown'] });
    render(<ApprovalSheet approval={a} list={[p]} onApply={onApply} onClose={nope} />);
    expect(screen.getByText(/Заказчик убрал 3 позиции/)).toBeTruthy();
    expect(screen.getAllByRole('listitem').map(x => x.textContent)).toEqual(['УЗИП', 'Установка корпуса щитка', 'unknown']);
    expect(screen.getByText(/вариант «Надёжный»/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Записать в проект' }));
    expect(onApply).toHaveBeenCalledWith(p, a);
  });

  it('чужой проект записать нельзя, окно объясняет почему', () => {
    const p = project();
    const onClose = vi.fn();
    render(<ApprovalSheet approval={approval(p, { ref: 'другой', name: '' })} list={[p]} onApply={nope} onClose={onClose} />);
    expect(screen.getByText('Без названия')).toBeTruthy();
    expect(screen.getByText('Все позиции сметы оставлены.')).toBeTruthy();
    expect(screen.getByText(/Проекта с этой сметой нет на этом устройстве/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Записать/ })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Закрыть' })[0]);
    expect(onClose).toHaveBeenCalled();
  });

  it('верный код подтверждён, неверный и пропущенный требуют отдельного решения', async () => {
    const p = project({ signCode: '123456' });
    const show = (text: string, signed?: boolean) => render(<ApprovalSheet approval={approval(p)} reply={{ text, ...(signed === undefined ? {} : { signed }) }} list={[p]} onApply={nope} onClose={nope} />);
    const good = show(await signReply(p.id, '123456', 'ответ'));
    expect(screen.getByText('Проверяем код…')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Записать в проект' }).hasAttribute('disabled')).toBe(true);
    await waitFor(() => expect(screen.getByText('Код подтверждён')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Записать в проект' }).hasAttribute('disabled')).toBe(false);
    good.unmount();
    const bad = show(await signReply(p.id, '654321', 'ответ'));
    await waitFor(() => expect(screen.getByText(/Код не совпал с кодом проекта/)).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Записать без подтверждения' })).toBeTruthy();
    bad.unmount();
    const none = show('ответ');
    await waitFor(() => expect(screen.getByText(/Согласовано без кода/)).toBeTruthy());
    none.unmount();
    show('ответ', true);
    expect(screen.getByText('Код подтверждён')).toBeTruthy();
  });
});

describe('ответ заказчика по изменениям', () => {
  const show = (p: Project, o: OrderReply, onOrder = vi.fn()) => {
    render(<ApprovalSheet approval={null} order={o} list={[p]} onApply={nope} onOrder={onOrder} onClose={nope} />);
    return onOrder;
  };

  it('показывает разницу и записывает согласие в проект', () => {
    const p = project({ orders: [order()] });
    const o = answer(p);
    const onOrder = show(p, o);
    expect(screen.getByText(/Больше на 50,00 BYN, до изменений 1\s?250,00 BYN/)).toBeTruthy();
    expect(screen.queryByText(/другая сумма/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Записать в проект' }));
    expect(onOrder).toHaveBeenCalledWith(p, o);
  });

  it('предупреждает, если заказчик открыл старую ссылку', () => {
    const p = project({ orders: [order({ total: 1400 })] });
    show(p, answer(p, { total: 1200 }));
    expect(screen.getByText(/Меньше на 50,00 BYN/)).toBeTruthy();
    expect(screen.getByText(/другая сумма: 1\s?400,00 BYN/)).toBeTruthy();
  });

  it('без таких изменений или без проекта записать нечего', () => {
    const p = project();
    const first = render(<ApprovalSheet approval={null} order={answer(p, { total: 1250 })} list={[p]} onApply={nope} onOrder={nope} onClose={nope} />);
    expect(screen.getByText(/Сумма не изменилась/)).toBeTruthy();
    expect(screen.getByText(/нет изменений № 2/)).toBeTruthy();
    first.unmount();
    show(p, answer(p, { ref: 'другой', name: '', base: null }));
    expect(screen.getByText(/Проекта с этими изменениями нет/)).toBeTruthy();
    expect(screen.queryByText(/до изменений/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Записать/ })).toBeNull();
  });
});
