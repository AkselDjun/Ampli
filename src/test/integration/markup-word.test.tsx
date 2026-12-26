import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { packPass, passPage, unpackPass } from '../../core/panelpass';
import { snapshot } from '../../core/sent';
import { packEstimate, unpackEstimate } from '../../core/share';
import type { EstimateShare } from '../../core/share';
import { emptyLib } from '../../store/lib';
import { init, reducer } from '../../store/reducer';
import type { Project } from '../../core/types';
import { EstimateView } from '../../ui/EstimateView';
import { estimateShareOf } from '../../ui/estimateShare';

const T = Date.parse('2026-12-01T09:00:00Z');

const recounted = (): Project => {
  const p = newProject({ ...sample(), sample: false }, 'Дом Анны');
  const { rows, c } = calcAll(p.lines, p.cfg, { at: T });
  let s = init({ list: [p], cur: p.id });
  s = reducer(s, { t: 'stage', n: 1, sent: snapshot(rows, T, 1500, { c, work: p.work }) });
  s = reducer(s, { t: 'orderAdd', total: 1700 });
  return s.list[0];
};

afterEach(cleanup);

describe('мастер поднял наценку и записал изменения', () => {
  it('заказчик в кабинете не видит слова о наценке', () => {
    const p = recounted();
    expect(p.orders?.[0]).toMatchObject({ base: 1500, total: 1700 });
    render(<EstimateView data={unpackEstimate(packEstimate(estimateShareOf(p, emptyLib(), 1))) as EstimateShare} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('tab', { name: /Изменения/ }));
    expect(document.body.textContent).toContain('С изменениями');
    expect(document.body.textContent).not.toMatch(/наценк/i);
  });

  it('владелец щитка в паспорте по ссылке не видит слова о наценке', () => {
    const p = recounted();
    const page = unpackPass(packPass(passPage(p, calcAll(p.lines, p.cfg, p), emptyLib().brand, 5)));
    expect(JSON.stringify(page)).toContain('Дом Анны');
    expect(JSON.stringify(page)).not.toMatch(/наценк/i);
  });
});
