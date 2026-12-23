import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../ui/App';
import { change, dlg, isOpen, netOpen, oldOpen } from './util';

vi.setConfig({ testTimeout: 60000 });

const switcher = () => screen.getByRole('button', { name: /^Проект: .*Открыть проект$/ });
const panel = () => screen.getByRole('dialog', { name: 'Проект' });
const tools = () => within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('button', { name: /^Инструменты/ });
const menu = () => screen.getByRole('menu', { name: /^Инструменты/ });

const addProject = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(switcher());
  await user.click(within(panel()).getByRole('button', { name: /^Новый проект/ }));
  await user.click(screen.getByRole('radio', { name: /^Вручную/ }));
  await user.click(screen.getByRole('radio', { name: /^Пустой проект/ }));
  await user.click(screen.getByRole('button', { name: 'Создать проект' }));
};

describe('навигация в шапке, меню инструментов и панели проекта', () => {
  it('открывает «Мои данные» аватаром исполнителя, который подсказывает о пустых реквизитах', async () => {
    const user = userEvent.setup();
    render(<App />);
    const me = screen.getByRole('button', { name: 'Мои данные, заполните реквизиты' });
    expect(me.querySelector('.me-dot')).not.toBeNull();
    await user.click(me);
    const d = dlg('Мои данные');
    await user.click(within(d).getByRole('radio', { name: 'Физлицо' }));
    change(d.querySelector('#mdName') as HTMLElement, 'Ковалёв Андрей');
    change(d.querySelector('#mdPhone') as HTMLElement, '+375 29 123-45-67');
    const done = screen.getByRole('button', { name: 'Мои данные: Ковалёв Андрей' });
    expect(done).toHaveTextContent('КА');
    expect(done.querySelector('.me-dot')).toBeNull();
  });

  it('открывает параметры сети из боковой панели', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(switcher()).toHaveTextContent(/1 фаза/);
    await user.click(switcher());
    expect(switcher()).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel()).getByText('Квартира · 1 фаза · 12 кВт')).toBeTruthy();
    await user.click(within(panel()).getByRole('button', { name: 'Изменить параметры сети' }));
    expect(screen.queryByRole('dialog', { name: 'Проект' })).toBeNull();
    expect(netOpen()).toBe(true);
  });

  it('показывает другие проекты и меняет текущий', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(switcher()).toHaveTextContent('Пример: двухкомнатная квартира');
    await addProject(user);
    expect(switcher()).toHaveTextContent('Проект 2');
    await user.click(switcher());
    const list = within(panel()).getByRole('heading', { name: 'Другие проекты' }).closest('section') as HTMLElement;
    const items = within(list).getAllByRole('button');
    expect(items.map(x => x.textContent)).toEqual(['Все проекты', expect.stringMatching(/^ПДПример: двухкомнатная квартира14 групп · сегодня/), 'Новый проектПо фото, описанию или вручную']);
    await user.click(items[1]);
    expect(screen.queryByRole('dialog', { name: 'Проект' })).toBeNull();
    expect(switcher()).toHaveTextContent('Пример: двухкомнатная квартира');
  });

  it('«Новый проект» открывает окно создания с выбором способа, «Все проекты» список', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(switcher());
    await user.click(within(panel()).getByRole('button', { name: /^Новый проект/ }));
    expect(isOpen('Новый проект')).toBe(true);
    expect(screen.getByRole('radio', { name: /^По фото или описанию/ })).toBeChecked();
    await user.keyboard('{Escape}');
    await user.click(switcher());
    await user.click(within(panel()).getByRole('button', { name: 'Все проекты' }));
    expect(isOpen('Проекты')).toBe(true);
    expect(isOpen('Новый проект')).toBe(false);
    expect(screen.getByRole('searchbox', { name: /^Найти проект/ })).toBeTruthy();
  });

  it('держит в панели проекта только объект и проекты', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(switcher());
    expect(within(panel()).getAllByRole('heading', { level: 3 }).map(x => x.textContent)).toEqual(['Этот объект', 'Другие проекты']);
    expect(within(panel()).queryByRole('button', { name: 'Комнаты' })).toBeNull();
    expect(within(panel()).queryByRole('button', { name: 'Обучение' })).toBeNull();
  });

  it('открывает инструменты и справку из меню «Инструменты»', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(tools()).toHaveAttribute('aria-haspopup', 'menu');
    await user.click(tools());
    expect(tools()).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu()).getAllByRole('menuitem').map(x => x.textContent)).toEqual(['По фото или описанию', 'Прикинуть цену', 'План квартиры', 'Старая проводка', 'Поиск неисправности', 'Вопрос по нормам', 'КалькуляторыОткроются в новой вкладке', 'Обучение', 'Сообщить о проблеме']);
    expect(within(menu()).getAllByRole('group').map(x => x.getAttribute('aria-label'))).toEqual(['Начать проект', 'На объекте', 'Справочник', 'Помощь']);
    await user.keyboard('{Escape}');
    await user.click(tools());
    await user.click(within(menu()).getByRole('menuitem', { name: 'Старая проводка' }));
    expect(oldOpen()).toBe(true);
    await user.keyboard('{Escape}');
    expect(oldOpen()).toBe(false);
    const cases: [string, string][] = [
      ['План квартиры', 'План квартиры'],
      ['Поиск неисправности', 'Поиск неисправности'],
      ['Вопрос по нормам', 'Вопрос по нормам'],
      ['Прикинуть цену', 'Прикинуть цену']
    ];
    for (const [item, title] of cases) {
      await user.click(tools());
      await user.click(within(menu()).getByRole('menuitem', { name: item }));
      expect(isOpen(title)).toBe(true);
      await user.keyboard('{Escape}');
      expect(isOpen(title)).toBe(false);
    }
    await user.click(tools());
    await user.click(within(menu()).getByRole('menuitem', { name: 'Сообщить о проблеме' }));
    expect(await screen.findByRole('dialog', { name: 'Сообщить о проблеме' })).toBeTruthy();
  });

  it('открывает калькуляторы в новой вкладке', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const user = userEvent.setup();
    render(<App />);
    await user.click(tools());
    await user.click(within(menu()).getByRole('menuitem', { name: /^Калькуляторы/ }));
    expect(open).toHaveBeenCalledWith('./calc/', '_blank', 'noopener');
    open.mockRestore();
  });

  it('закрывается крестиком и Esc и возвращает фокус кнопке', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(switcher());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Проект' })).toBeNull();
    expect(switcher()).toHaveFocus();
    expect(switcher()).toHaveAttribute('aria-expanded', 'false');
    await user.click(switcher());
    await user.click(within(panel()).getByRole('button', { name: 'Закрыть' }));
    expect(screen.queryByRole('dialog', { name: 'Проект' })).toBeNull();
  });

  it('подписывает кнопку меню «Ещё» для нижних вкладок телефона', () => {
    render(<App />);
    expect(tools().querySelector('.tl-s')).toHaveTextContent('Ещё');
  });
});
