import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NormSheet } from '../../ui/NormSheet';
import { calcAll } from '../../core/calc';
import { sample } from '../../core/templates';

const s = sample();
const a = calcAll(s.lines, s.cfg);
const ask = (q: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value: q } });

describe('окно «Вопрос по нормам»', () => {
  it('показывает ответ с пунктом, сверкой и ссылкой на документ', () => {
    render(<NormSheet open onClose={() => undefined} a={a} onGroup={() => undefined} />);
    ask('п. 11.19');
    expect(screen.getByRole('status').textContent).toBe('Найдено: 1 ответ');
    const card = screen.getByText('Нужна ли электроплите отдельная линия?').closest('details')!;
    expect(card.open).toBe(true);
    expect(within(card).getByText('СН 4.04.01-2019, п. 11.19')).toBeTruthy();
    expect(within(card).getByText(/^Сверено по тексту/)).toBeTruthy();
    expect(within(card).getByRole('link').getAttribute('href')).toMatch(/^https:/);
  });

  it('честно помечает пункт, который не сверен', () => {
    render(<NormSheet open onClose={() => undefined} a={a} onGroup={() => undefined} />);
    ask('сопротивление изоляции');
    expect(screen.getByText('Пункт не сверен по тексту')).toBeTruthy();
  });

  it('открывает группу проекта из ответа', () => {
    const onGroup = vi.fn();
    render(<NormSheet open onClose={() => undefined} a={a} onGroup={onGroup} />);
    ask('водонагреватель');
    fireEvent.click(within(screen.getByRole('group', { name: 'Группы проекта по этому вопросу' })).getAllByRole('button')[0]);
    expect(s.lines.map(l => l.id)).toContain(onGroup.mock.calls[0][0]);
  });

  it('без ответа не выдумывает его и ведёт к документам', () => {
    render(<NormSheet open onClose={() => undefined} a={a} onGroup={() => undefined} />);
    ask('молниезащита');
    expect(screen.getByRole('status').textContent).toBe('Проверенного ответа нет. Поищите в тексте документа.');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
