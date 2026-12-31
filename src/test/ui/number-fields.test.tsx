import { beforeEach, describe, expect, it } from 'vitest';
import { render, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { KEY } from '../../store/storage';
import type { Project } from '../../core/types';
import { stored } from '../stored';
import { sampleProject } from '../demo';
import { change, edTab, openMeas, wide } from './util';

const line = () => (stored().list as Project[]).find(p => p.id === 'own')?.lines[0] as Project['lines'][number];
const input = (root: HTMLElement, label: string | RegExp) => within(root).getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  wide(true);
  const own = { ...sampleProject(), id: 'own', name: 'Объект', sample: false } as Project;
  localStorage.setItem(KEY, JSON.stringify({ cur: own.id, list: [own] }));
  render(<App />);
});

const wrong = (field: HTMLInputElement, text: string, msg: string) => {
  change(field, text);
  expect(field.value).toBe(text);
  expect(field.getAttribute('aria-invalid')).toBe('true');
  const err = document.getElementById(field.getAttribute('aria-describedby') as string);
  expect(err?.textContent).toContain(msg);
};

describe('невозможное число остаётся в поле с ошибкой и не идёт в расчёт', () => {
  it('замеры в карточке группы', () => {
    edTab('Замеры');
    const ins = input(document.body, 'Замер сопротивления изоляции, МОм');
    for (const [t, m] of [['-1', 'Не меньше 0'], ['1.5.2', 'Введите число'], ['abc', 'Введите число'], ['999999', 'Не больше']] as const) {
      wrong(ins, t, m);
      expect(line().meas?.ins).toBe('');
    }
    change(ins, '1,5');
    expect(ins.getAttribute('aria-invalid')).not.toBe('true');
    expect(line().meas?.ins).toBe('1,5');
  });

  it('замеры на щитке', () => {
    openMeas();
    const zs = input(document.body, /^\d+: Петля фаза-нуль, Ом$/);
    wrong(zs, '-1', 'Больше 0');
    expect(document.body.textContent).not.toContain('В норме, до');
    wrong(zs, '0.5.2', 'Введите число');
    change(zs, '');
    expect(zs.value).toBe('');
  });

  it('мощность и количество приборов', () => {
    edTab('Приборы');
    const w = document.querySelector<HTMLInputElement>('#editor .a-w input') as HTMLInputElement;
    const n = document.querySelector<HTMLInputElement>('#editor .a-n input') as HTMLInputElement;
    wrong(w, '-500', 'не меньше 0');
    expect(line().apps[0].w).toBe('');
    wrong(n, '2,5', 'только целое число');
    expect(line().apps[0].n).toBe('');
    change(w, '1 500');
    change(n, '2');
    expect(line().apps[0]).toMatchObject({ w: '1500', n: '2' });
  });
});
