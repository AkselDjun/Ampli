import { describe, expect, it } from 'vitest';
import { calcLine, cfgN } from '../../core/calc';
import { SN_CH2_AT } from '../../core/norms';
import { NORM_CARDS } from '../../core/normcards';
import { normImpact } from '../../core/normdiff';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';

const c = cfgN(defaultCfg(), SN_CH2_AT);
const card = (id: string): string => {
  const x = NORM_CARDS.find(k => k.id === id);
  return x ? [x.a, x.note ?? ''].join(' ') : '';
};

describe('ответы по нормам', () => {
  it('says that lights in living rooms need an RCD (ТКП 339-2022 с изм. № 1, п. 4.3.18.5)', () => {
    expect(card('rcd-light')).not.toContain('не требуется');
    expect(card('rcd-light')).not.toContain('строже пункта');
  });

  it('quotes the amended limit of 32 A for outdoor sockets (ТКП 339-2022 с изм. № 1, п. 4.3.18.5)', () => {
    expect(card('rcd-outdoor')).not.toContain('до 20 А');
    expect(card('rcd-outdoor')).toContain('до 32 А');
  });

  it('does not ask to hard-wire a gas boiler as electric heating (СН 4.04.01-2019, п. 14.4)', () => {
    const boiler = mkLine('Котёл', 'power', 8, [['Газовый котёл с насосом', 200, 1]]);
    expect(calcLine(boiler, c).notes.join(' ')).not.toContain('п. 14.4');
    const p = { ...newProject({ sample: false, cfg: defaultCfg(), lines: [boiler] }, 'Дом'), created: SN_CH2_AT - 86400000 };
    expect(normImpact(p, SN_CH2_AT)).toEqual([]);
  });

});
