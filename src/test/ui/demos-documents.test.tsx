import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, within } from '@testing-library/react';
import { EstimateView } from '../../ui/EstimateView';
import { OwnerView } from '../../ui/Passport';
import { PrintDoc } from '../../ui/PrintDoc';
import type { PrintMode } from '../../ui/WorkSheet';
import { calcAll } from '../../core/calc';
import { cabinetOf } from '../../core/cabinet';
import { examples } from '../../core/examples';
import type { DemoKind, Project } from '../../core/types';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });

let made: Project[] = [];
beforeAll(() => { made = examples(Date.now()); });

const of = (kind: DemoKind): Project => {
  const p = made.find(x => x.demo === kind);
  if (!p) throw new Error(kind);
  return p;
};

const DOCS: Record<DemoKind, PrintMode[]> = {
  house: ['report', 'estimate', 'proto', 'stickers', 'tags', 'passport', 'a3', 'hidden', 'accept', 'assembly', 'order', 'walk', 'call', 'gegn', 'res', 'plan', 'walls'],
  flat: ['report', 'estimate', 'stickers', 'tags', 'passport', 'a3', 'hidden', 'wiring', 'accept', 'old', 'assembly', 'plan', 'walls'],
  part: ['part', 'report'],
};

describe('documents of the examples', () => {
  it.each(Object.entries(DOCS).flatMap(([kind, list]) => list.map(m => [kind as DemoKind, m] as const)))('%s prints %s without gaps', (kind, mode) => {
    const p = of(kind);
    render(<PrintDoc p={p} a={calcAll(p.lines, p.cfg, p)} mode={mode} />);
    const text = document.querySelector('.printdoc')?.textContent ?? '';
    expect(text.length).toBeGreaterThan(100);
    expect(text).not.toMatch(/undefined|null|NaN|Infinity|Invalid/);
  });
});

describe('what the customer and the owner see', () => {
  it.each(['house', 'flat'] as const)('%s opens as a customer link on every tab', async kind => {
    const p = of(kind);
    const cab = cabinetOf(p, 'ИП Петров', ['УНП 100000001'], 5000);
    render(<EstimateView data={{ p, prices: {}, labor: {}, company: 'ИП Петров', contacts: '+375 29 000-00-00', at: Date.now(), ref: p.id, cab }} onClose={() => undefined} />);
    const v = document.querySelector('.est-view') as HTMLElement;
    const tabs = within(v).getAllByRole('tab');
    expect(tabs.length).toBeGreaterThan(2);
    for (const t of tabs) {
      fireEvent.click(t);
      expect(t.getAttribute('aria-selected')).toBe('true');
      expect(v.textContent).not.toMatch(/undefined|NaN|Invalid/);
    }
  });

  it.each(['house', 'flat'] as const)('%s opens as an owner passport', kind => {
    const p = of(kind);
    render(<OwnerView project={p} onAdd={() => undefined} />);
    expect(document.body.textContent).toContain(p.address);
  });
});
