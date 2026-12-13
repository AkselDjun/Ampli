import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { TierCards } from '../../ui/Tiers';
import { sampleProject } from '../../core/project';
import { tierEstimates, tierPriceNames } from '../../core/tiers';

describe('tier cards', () => {
  it('show the split, the difference from the base tier and what is added and replaced', () => {
    const p = sampleProject();
    const prices: Record<string, number> = {};
    tierPriceNames(p).forEach(n => { if (!n.startsWith('УЗИП')) prices[n] = 10; });
    const list = tierEstimates(p, prices, {}, [0, 0, 0]);
    const { container } = render(<TierCards list={list} cur="base" onPick={() => {}} name="t" />);
    const cards = [...container.querySelectorAll('.tier')];
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('.tier-delta')).toBeNull();
    expect(cards[1].querySelector('.tier-delta')?.textContent).toMatch(/^\+.+ BYN к базовому$/);
    expect(cards[1].querySelector('.tier-split')?.textContent).toMatch(/^материалы .+ · работы .+$/);
    expect(cards[1].querySelector('.tier-list')?.textContent).toContain('Реле контроля напряжения');
    expect(cards[1].querySelector('.tier-nil')?.textContent).toBe('нет цены');
    expect(cards[1].querySelector('.tier-warn')?.textContent).toBe('Без цены 1 поз., в итог не вошли');
    expect(cards[0].querySelector('.tier-warn')).toBeNull();
    expect([...cards[2].querySelectorAll('.tier-lt')].map(x => x.textContent)).toEqual(['Добавлено', 'Заменено']);
    expect(cards[0].querySelector('details')).toBeNull();
    expect(cards[1].querySelector('summary')?.textContent).toBe('Состав: +5 поз.');
    expect(cards[2].querySelector('summary')?.textContent).toMatch(/^Состав: \+\d+ поз\., −3 поз\.$/);
  });
});
