import { describe, expect, it } from 'vitest';
import { STAGES, normStage, stageNext, stageOf } from '../../core/stage';

describe('этап проекта', () => {
  it('пять этапов от расчёта до сдачи', () => {
    expect(STAGES.map(s => s.name)).toEqual(['Расчёт', 'Смета отправлена', 'Монтаж', 'Приёмка', 'Сдан']);
  });

  it('у каждого этапа кроме последнего есть следующий шаг с переходом', () => {
    for (const s of STAGES.slice(0, -1)) {
      expect(s.next.length).toBeGreaterThan(0);
      expect(s.act).toBeDefined();
    }
    expect(STAGES[4].act).toBeUndefined();
  });

  it('этап без значения считается расчётом', () => {
    expect(stageOf({})).toBe(0);
    expect(stageOf({ stage: 3 })).toBe(3);
  });

  it('чужие значения сводятся к допустимым', () => {
    expect(normStage(7)).toBe(4);
    expect(normStage(-2)).toBeUndefined();
    expect(normStage(2.6)).toBe(2);
    expect(normStage('3')).toBeUndefined();
    expect(normStage(0)).toBeUndefined();
    expect(normStage(Number.NaN)).toBeUndefined();
  });

  it('на расчёте следующий шаг зависит от проекта', () => {
    const empty = stageNext(0, { live: 0, bad: 0 });
    expect(empty.next).toBe('Впишите приборы в группы');
    expect(empty.act).toBeUndefined();
    const bad = stageNext(0, { live: 3, bad: 2 });
    expect(bad.next).toBe('Исправьте 2 нарушения щитка до отправки сметы');
    expect(bad.act?.sheet).toBe('network');
    expect(stageNext(0, { live: 3, bad: 1, first: { group: { id: 'a', no: '03' } } })).toEqual({ next: 'Исправьте нарушение в группе 03 до отправки сметы', act: { label: 'Открыть группу 03', sheet: 'group', group: 'a' } });
    const ok = stageNext(0, { live: 3, bad: 0 });
    expect(ok.next).toBe('Нарушений нет: отправьте смету заказчику');
    expect(ok.act?.label).toBe('Открыть смету');
  });

  it('на следующих этапах шаг не зависит от проекта', () => {
    for (let n = 1; n < STAGES.length; n++) expect(stageNext(n, { live: 3, bad: 0 })).toEqual({ next: STAGES[n].next, act: STAGES[n].act });
  });
  it('на «Приёмке» сначала нарушения, потом акты', () => {
    const s = stageNext(3, { live: 3, bad: 2, first: { group: { id: 'a', no: '24' } } });
    expect(s).toEqual({ next: 'Исправьте 2 нарушения до сдачи объекта, первое в группе 24', act: { label: 'Открыть группу 24', sheet: 'group', group: 'a' } });
    for (const n of [1, 2, 4]) expect(stageNext(n, { live: 3, bad: 2 })).toEqual({ next: STAGES[n].next, act: STAGES[n].act });
  });
});
