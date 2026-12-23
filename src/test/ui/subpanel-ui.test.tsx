import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { change, edPop, rowNo, toastText, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const panels = () => screen.getByRole('group', { name: 'Щитки проекта' });
const editor = () => document.getElementById('editor') as HTMLElement;

const addBath = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
  await user.click(screen.getByRole('menuitem', { name: /^Подщиток / }));
  change(await within(editor()).findByLabelText('Название подщитка'), 'Баня');
};

const addGroup = async (user: ReturnType<typeof userEvent.setup>, name: string, watts: string) => {
  await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
  await user.click(screen.getByRole('menuitem', { name: /^Силовая / }));
  change(await within(editor()).findByLabelText('Название группы'), name);
  await user.click(within(editor()).getByRole('button', { name: /свой прибор/i }));
  change(within(editor()).getAllByLabelText(/^Мощность/)[0], watts);
};

describe('подщиток на главном экране', () => {
  it('создаётся из меню, открывает свой список и получает питание от главного щитка', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByRole('group', { name: 'Щитки проекта' })).toBeNull();
    await addBath(user);
    expect(within(panels()).getByRole('button', { name: /^Баня/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Групп в подщитке пока нет')).toBeTruthy();
    await addGroup(user, 'Каменка', '6000');
    expect(rowNo(1)).toHaveTextContent('Каменка');
    expect(document.querySelectorAll('.rows .row')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /^Питание подщитка/ }));
    expect(within(editor()).getByText('Автомат питания', { selector: '.lbl' }).parentElement).toHaveTextContent(/C\d+/);
    await user.click(within(panels()).getByRole('button', { name: /^Главный щиток/ }));
    expect(screen.getByRole('button', { name: /Баня.*подщиток/ })).toBeTruthy();
  });

  it('не предлагает подщиток внутри подщитка', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    await addBath(user);
    await user.click(screen.getByRole('button', { name: 'Добавить группу' }));
    expect(screen.queryByRole('menuitem', { name: /^Подщиток / })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: /^Из комнат / })).toBeNull();
  });

  it('переносит группу между щитками из окошка автомата', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    await addBath(user);
    await user.click(within(panels()).getByRole('button', { name: /^Главный щиток/ }));
    const name = rowNo(1).querySelector('.row-name')?.textContent as string;
    await user.click(rowNo(1));
    await within(editor()).findByLabelText('Название группы');
    const pop = edPop('Автомат');
    await user.selectOptions(within(pop).getByLabelText('Стоит в щитке'), 'Баня');
    expect(within(panels()).getByRole('button', { name: /^Баня/ })).toHaveAttribute('aria-pressed', 'true');
    expect(rowNo(1)).toHaveTextContent(name);
  });

  it('после удаления подщитка его группы остаются в главном, а «Вернуть» собирает всё обратно', async () => {
    wide(true);
    const user = userEvent.setup();
    render(<App />);
    const before = document.querySelectorAll('.rows .row').length;
    await addBath(user);
    await addGroup(user, 'Каменка', '6000');
    await user.click(screen.getByRole('button', { name: /^Питание подщитка/ }));
    await user.click(await within(editor()).findByRole('button', { name: 'Удалить подщиток' }));
    expect(toastText()).toContain('Его группы теперь в главном щитке');
    expect(document.querySelectorAll('.rows .row')).toHaveLength(before + 1);
    await user.click(screen.getByRole('button', { name: 'Вернуть' }));
    expect(within(panels()).getByRole('button', { name: /^Баня 1/ })).toBeTruthy();
  });
});
