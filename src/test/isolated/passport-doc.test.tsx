import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DoorSticker, OwnerView, PassportDoc } from '../../ui/Passport';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { normProfile } from '../../core/profile';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import type { Project } from '../../core/types';

const save = vi.hoisted(() => vi.fn());
vi.mock('../../ui/download', () => ({ download: save }));

const SIGN = 'data:image/png;base64,iVBORw0KGgo=';
const app = (name: string, w: number) => ({ id: name, name, w, n: 1 });
const project = (patch: Partial<Project> = {}, name = 'Квартира'): Project => ({
  ...newProject({
    sample: false,
    cfg: { supply: 1, alloc: 10, prot: 'rcd' } as never,
    lines: [
      { id: 'a', name: 'Кухня', type: 'socket', phase: 'L1', len: 10, zone: 'Кухня', apps: [app('Чайник', 2200), { ...app('СВЧ-печь', 2100), alt: true }, { ...app('Тостер', 2000), alt: true }] },
      { id: 'b', name: 'Свет', type: 'light', phase: 'L1', len: 10, zone: '', apps: [app('Люстра', 100)] }
    ]
  }, name),
  ...patch
});
const doc = (p: Project) => render(<PassportDoc p={p} a={calcAll(p.lines, p.cfg)} />).container;

afterEach(() => { save.mockClear(); });

describe('паспорт щитка', () => {
  it('в печати есть владелец, исполнитель, предел групп, подписи и история работ', () => {
    const t = doc(project({ address: 'Минск', client: 'Петрова', author: 'Иванов', signs: { master: SIGN, client: SIGN }, acts: { end: '2026-11-20', recheck: 3 } as never }));
    expect(t.textContent).toContain('Квартира, Минск');
    expect(t.textContent).toContain('Владелец: Петрова');
    expect(t.textContent).toContain('Исполнитель: Иванов');
    expect(t.textContent).toMatch(/Предельная нагрузка группы около/);
    expect(t.textContent).toMatch(/Не включайте одновременно/);
    expect(t.textContent).toContain('Плановая проверка щитка: 20.11.2029');
    expect(t.textContent).toContain('История работ');
    expect(screen.getByAltText('Подпись исполнителя')).toBeTruthy();
    expect(screen.getByAltText('Подпись владельца')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Добавить в календарь' })).toBeNull();
  });

  it('без данных объекта не печатает пустых строк', () => {
    const t = doc({ ...project(), name: '', signs: undefined });
    expect(t.textContent).toContain('Без названия');
    expect(t.textContent).not.toMatch(/Владелец: |Исполнитель: |Плановая проверка|undefined|null/);
    expect(screen.queryByAltText(/^Подпись/)).toBeNull();
  });

  it('владелец ставит проверку в календарь и открывает проект', () => {
    const onAdd = vi.fn();
    const { container } = render(<OwnerView project={project({ acts: { end: '2026-11-20', recheck: 3 } as never })} onAdd={onAdd} />);
    expect(container.textContent).toMatch(/Кухня, до /);
    fireEvent.click(screen.getByRole('button', { name: 'Добавить в календарь' }));
    expect(save).toHaveBeenCalledWith('proverka-shchitka.ics', expect.stringContaining('BEGIN:VCALENDAR'), expect.stringContaining('text/calendar'));
    fireEvent.click(screen.getByRole('button', { name: 'Открыть проект в Ampli' }));
    expect(onAdd).toHaveBeenCalled();
  });

  it('наклейка на дверцу есть только у паспорта с адресом и называет мастера', () => {
    const lib = { ...emptyLib(), brand: normProfile({ person: 'Иванов Иван', phone: '+375291234567' }) };
    const sticker = (p: Project) => render(<LibContext value={{ lib, dispatch: () => undefined }}><DoorSticker p={p} /></LibContext>);
    const none = sticker(project());
    expect(none.container.textContent).toBe('');
    none.unmount();
    const { container } = sticker(project({ pass: { id: 'a'.repeat(20), key: 'b'.repeat(43), at: 1, mark: '' } as never }));
    expect(container.textContent).toContain('Паспорт электрощита');
    expect(container.querySelector('.door-m')?.textContent).toMatch(/375/);
  });
});
