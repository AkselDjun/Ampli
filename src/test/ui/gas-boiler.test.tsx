import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PlanSheet } from '../../ui/PlanSheet';
import { newProject } from '../../core/project';
import { blank } from '../../core/templates';

vi.setConfig({ testTimeout: 30000 });

const draftOf = (text: string): string => {
  const p = newProject(blank(), 'Дом');
  const view = render(<PlanSheet open onClose={() => {}} p={{ ...p, cfg: { ...p.cfg, obj: 'house' } }} dispatch={() => {}} />);
  const d = screen.getByRole('dialog', { name: 'Черновик по фото или описанию' });
  fireEvent.change(within(d).getByLabelText(/^Коротко о доме/), { target: { value: text } });
  fireEvent.click(within(d).getByRole('button', { name: 'Собрать черновик' }));
  const out = Array.from(d.querySelectorAll('.plan-row b')).map(b => b.textContent).join('; ');
  view.unmount();
  return out;
};

describe('дом с газовым котлом и электрической плитой', () => {
  it('слова «газовый котёл» не убирают варочную панель и духовой шкаф', () => {
    expect(draftOf('4 комнаты')).toContain('Варочная панель');
    expect(draftOf('4 комнаты, газовая плита')).not.toContain('Варочная панель');
    expect(draftOf('4 комнаты, газовый котёл')).toContain('Варочная панель');
  });
});
