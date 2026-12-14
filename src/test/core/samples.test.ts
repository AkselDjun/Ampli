import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../../core/profile';
import { calcAll } from '../../core/calc';
import { checksOf } from '../../core/checks';
import { contentFor, sample, type TplKey } from '../../core/templates';
import { houseSample } from '../../core/houseSample';
import { HOUSE_SAMPLE_NAME, normProject } from '../../core/project';
import { isWetRoom } from '../../core/wet';
import { changedIds } from '../../core/sent';
import { protocolRows } from '../../core/protocol';
import { docsGaps } from '../../core/ready';
import { recheckState } from '../../core/recheck';
import { nextCheck } from '../../core/checklist';
import { buildSpec } from '../../core/spec';
import { showsStage } from '../../core/stage';
import { workOpt } from '../../core/deal';
import type { Content, Project } from '../../core/types';
import { withoutIds } from '../integration/full';

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);

const calcOf = (c: Content | Project) => calcAll(c.lines, c.cfg, { ...c, at: NOW });

const KEYS: TplKey[] = ['studio', 'k1', 'k2', 'k3', 'house'];

describe('стартовые шаблоны', () => {
  it('у каждой группы есть помещение, мокрые помещения отмечены', () => {
    KEYS.forEach(k => [true, false].forEach(elec => {
      const c = contentFor(k, elec);
      c.lines.forEach(l => {
        expect(l.zone, k + ' ' + l.name).toBeTruthy();
        if (isWetRoom(l.zone)) expect(l.wet, k + ' ' + l.name).toBe(true);
      });
    }));
  });

  it('считаются без нарушений и укладываются в выделенную мощность', () => {
    KEYS.forEach(k => [true, false].forEach(elec => {
      const c = contentFor(k, elec);
      const a = calcOf(c);
      expect(a.rows.filter(x => x.r.status === 'bad').map(x => x.l.name), k).toEqual([]);
      expect(a.rows.filter(x => x.r.status === 'warn').map(x => x.l.name), k).toEqual([]);
      expect(checksOf(a).filter(x => x.k === 'bad').map(x => x.t), k).toEqual([]);
      expect(a.P / 1000, k).toBeLessThanOrEqual(a.c.alloc);
      expect(a.hint3, k).toBe(false);
    }));
  });

  it('у кухонных розеток мощные приборы отмечены «Не одновременно»', () => {
    KEYS.forEach(k => {
      const kitchen = contentFor(k, true).lines.find(l => l.name === 'Розетки: кухня');
      expect(kitchen?.apps.filter(x => x.alt).length, k).toBeGreaterThan(1);
    });
  });

  it('в частном доме группы одного УЗО на одной фазе, плита трёхфазная', () => {
    const a = calcOf(contentFor('house', true));
    expect(a.rows.find(x => x.l.name === 'Электроплита')?.r.three).toBe(true);
    a.uzos.filter(u => a.rows.filter((x, i) => u.groups.includes(i) && x.r.three).length === 0).forEach(u => expect(u.four, u.zone).toBe(false));
    expect(a.uzos.find(u => u.zone === 'Ванная')?.ma).toBe(10);
  });

  it('пример квартиры показывает УЗО на помещение и дифавтоматы вместе', () => {
    const a = calcOf(sample());
    expect(a.rows.some(x => x.r.rcbo)).toBe(true);
    expect(a.uzos.length).toBe(3);
    expect(a.rows.every(x => x.r.status === 'ok')).toBe(true);
  });
});

describe('пример частного дома', () => {
  const p = houseSample(NOW);
  const a = calcOf(p);

  it('открывается как пример на этапе приёмки', () => {
    expect(p.name).toBe(HOUSE_SAMPLE_NAME);
    expect(p.sample).toBe(true);
    expect(p.stage).toBe(3);
    expect(showsStage(p)).toBe(true);
    expect(showsStage({ sample: true })).toBe(false);
    expect(p.cfg.obj).toBe('house');
    expect(a.c.supply).toBe(3);
  });

  it('считается без замечаний по нормам', () => {
    expect(a.rows.filter(x => x.r.status !== 'ok').map(x => x.l.name + ': ' + x.r.notes.join(' '))).toEqual([]);
    expect(checksOf(a).filter(x => x.k === 'bad' || x.k === 'warn').map(x => x.t)).toEqual([]);
    expect(a.P / 1000).toBeLessThanOrEqual(a.c.alloc);
    expect(a.inIn).not.toBeNull();
    expect(a.house?.rz).toBe(14);
    expect(a.house?.sip.S).not.toBeNull();
  });

  it('задействует защиту, реле приоритета и аппараты, заданные вручную', () => {
    expect(a.uzos.length).toBeGreaterThanOrEqual(5);
    expect(a.uzos.find(u => u.zone === 'Ванная')).toMatchObject({ ma: 10, rt: 'A', brand: 'ABB' });
    expect(a.rows.filter(x => x.r.rcbo).length).toBeGreaterThanOrEqual(3);
    expect(a.rows.filter(x => x.r.three).length).toBeGreaterThanOrEqual(3);
    expect(a.prio?.p.length).toBe(1);
    expect(a.prio?.s.length).toBe(2);
    expect(p.lines.filter(l => l.dev).length).toBeGreaterThanOrEqual(2);
    expect(p.lines.some(l => l.have?.includes('cab'))).toBe(true);
    expect(p.lines.some(l => l.perSocket)).toBe(true);
    expect(p.lines.filter(l => l.out).length).toBeGreaterThanOrEqual(3);
    expect(p.lines.filter(l => l.wet).length).toBeGreaterThanOrEqual(3);
    expect(p.lines.some(l => l.apps.some(x => x.alt))).toBe(true);
    expect(p.lines.some(l => l.notes?.some(n => n.done)) && p.lines.some(l => l.notes?.some(n => !n.done))).toBe(true);
  });

  it('замеры проходят по нормам, кроме группы, добавленной после сметы', () => {
    const rows = protocolRows(a);
    expect(rows.filter(r => r.verdict === 'bad')).toEqual([]);
    expect(rows.filter(r => r.verdict === 'none').length).toBe(1);
    const gaps = docsGaps(p, a, emptyProfile(), ['proto', 'accept', 'hidden']).map(g => g.id);
    expect(gaps).toContain('meas');
    expect(gaps).not.toContain('bad');
    expect(gaps).not.toContain('pdate');
    expect(gaps).not.toContain('pdev');
    expect(gaps).not.toContain('dates');
  });

  it('помнит смету, согласование и изменения после отправки', () => {
    expect(changedIds(p.sent, a.rows).size).toBe(2);
    expect(p.deal?.tier).toBe('safe');
    expect(p.deal?.drop.every(d => p.opt?.includes(d))).toBe(true);
    expect(p.opt).toContain(workOpt('floor'));
    expect(nextCheck(p.checks)?.id).toBe('docs');
    expect(recheckState(p, NOW)).toBe('later');
    expect(p.acts?.recheck).toBe(3);
  });

  it('собирает тёплый пол, слаботочку и осмотр старой проводки', () => {
    const spec = buildSpec(a).map(s => s.name);
    expect(spec.some(n => n.startsWith('Нагревательный мат'))).toBe(true);
    expect(spec.some(n => n.startsWith('Кабель UTP'))).toBe(true);
    expect(new Set(p.old?.obs?.map(o => o.lvl))).toEqual(new Set(['now', 'fix', 'adv', 'check']));
  });

  it('проходит нормализацию без потерь', () => {
    const back = normProject(JSON.parse(JSON.stringify(p)), true) as Project;
    expect(withoutIds(back)).toEqual(withoutIds(p));
    expect(back.lines.map(l => l.id)).toEqual(p.lines.map(l => l.id));
  });
});
