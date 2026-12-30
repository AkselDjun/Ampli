import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../../core/types';
import type { Place } from '../../core/notices';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { aim } from '../../ui/aim';
import { openPlace } from '../../ui/openPlace';
import type { PlaceActs } from '../../ui/openPlace';
import { APP_SHEET } from '../../app/types';

const plain = (): Project => ({ ...newProject({ ...sample(), sample: false }, 'Объект'), id: 'p1' });
const partial = (): Project => ({ ...plain(), lines: [], part: { rooms: [{ id: 'r1', name: 'Кухня' }], lines: [] } as unknown as Project['part'] });

let acts: { [K in keyof PlaceActs]: ReturnType<typeof vi.fn<PlaceActs[K]>> };
const frames = (ms = 100) => vi.advanceTimersByTime(ms);
const page = (html: string) => { document.body.innerHTML = '<div class="sheet" data-kind="page">' + html + '</div>'; };
const open = (at: Place, p = plain()) => { openPlace(p, at, acts); frames(); };

beforeEach(() => {
  vi.useFakeTimers();
  acts = { project: vi.fn(), sheet: vi.fn(), groups: vi.fn(), group: vi.fn(), net: vi.fn(), old: vi.fn(), meas: vi.fn(), date: vi.fn(), part: vi.fn() };
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('место, которое открывает уведомление', () => {
  it('группа, параметры сети, старая проводка и замеры открываются сами', () => {
    open({ k: 'group', id: 'g1' });
    open({ k: 'net' });
    open({ k: 'old' });
    open({ k: 'meas', id: 'g2', focus: 'pDate' });
    expect(acts.group).toHaveBeenCalledWith('g1');
    expect(acts.net).toHaveBeenCalledOnce();
    expect(acts.old).toHaveBeenCalledOnce();
    expect(acts.meas).toHaveBeenCalledWith('g2', 'pDate');
    expect(acts.project).toHaveBeenCalledWith('p1');
  });

  it('закупка, обход и сборка открывают свою вкладку', () => {
    open({ k: 'shop' });
    open({ k: 'walk' });
    open({ k: 'build' });
    expect(acts.sheet.mock.calls).toEqual([[APP_SHEET.SHOP, 'buy'], [APP_SHEET.WORK, 'walk'], [APP_SHEET.PANEL, 'assembly']]);
  });

  it('пункт чек-листа получает фокус, а свёрнутый раздел раскрывается', () => {
    page('<details><summary>Щиток</summary><div data-check="c1"><input type="checkbox"></div></details>');
    open({ k: 'check', id: 'c1' });
    expect(acts.sheet).toHaveBeenCalledWith(APP_SHEET.WORK, 'check');
    expect(document.querySelector('details')?.open).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('input'));
  });

  it('изменения, ссылка, даты и подписи прокручиваются к своему блоку', () => {
    page('<h3 id="chg-h">Изменения</h3><div class="live-l"></div><input id="aStart"><section id="wk-signs"><button>Подписать</button></section>');
    const at = () => document.activeElement;
    open({ k: 'changes' });
    expect(at()?.id).toBe('chg-h');
    open({ k: 'link' });
    expect(at()?.className).toContain('live-l');
    open({ k: 'docs', at: 'dates' });
    expect(at()?.id).toBe('aStart');
    open({ k: 'docs', at: 'signs' });
    expect(at()?.textContent).toBe('Подписать');
    open({ k: 'docs' });
    expect(acts.sheet).toHaveBeenLastCalledWith(APP_SHEET.WORK, 'docs');
  });

  it('помещение находится без учёта регистра, а без заголовка открывается его первая группа', () => {
    const p = plain();
    const line = p.lines.find(l => l.zone);
    const zone = line?.zone ?? '';
    document.body.innerHTML = '<div class="zone-h" data-zone="' + zone + '"></div>';
    open({ k: 'room', zone: zone.toUpperCase() }, p);
    expect(acts.groups).toHaveBeenCalledOnce();
    expect(document.querySelector('.zone-h')?.classList.contains('aimed')).toBe(true);
    expect(acts.group).not.toHaveBeenCalled();
    document.body.innerHTML = '';
    openPlace(p, { k: 'room', zone }, acts);
    frames(5000);
    expect(acts.group).toHaveBeenCalledWith(line?.id);
  });

  it('в частичных работах ведёт к помещению или линии', () => {
    document.body.innerHTML = '<div class="pw-room" data-zone="Кухня"></div>';
    const room = document.querySelector('.pw-room');
    open({ k: 'room', zone: 'кухня' }, partial());
    expect(acts.part).toHaveBeenCalledWith('work');
    expect(document.activeElement).toBe(room);
    open({ k: 'part', tab: 'work', line: 'l1' }, partial());
    expect(acts.part).toHaveBeenLastCalledWith('work', 'l1');
    (document.activeElement as HTMLElement).blur();
    open({ k: 'part', tab: 'work', zone: 'Кухня' }, partial());
    expect(document.activeElement).toBe(room);
  });

  it('дата открывается в «Проектах» и не меняет открытый проект', () => {
    document.body.innerHTML = '<div class="dt-box"><button data-visit="v1">Замер</button></div>';
    open({ k: 'date', id: 'v1' });
    expect(acts.project).not.toHaveBeenCalled();
    expect(acts.date).toHaveBeenCalledWith('p1');
    expect(document.activeElement?.textContent).toBe('Замер');
  });
});

describe('подсветка места', () => {
  it('ждёт, пока раздел загрузится, и снимает подсветку сама', () => {
    aim(['#late']);
    frames(500);
    document.body.innerHTML = '<button id="late">Место</button>';
    frames(100);
    const el = document.querySelector('#late');
    expect(document.activeElement).toBe(el);
    expect(el?.classList.contains('aimed')).toBe(true);
    frames(2000);
    expect(el?.classList.contains('aimed')).toBe(false);
  });

  it('новое нажатие отменяет прежний поиск', () => {
    aim(['#first']);
    aim(['#second']);
    document.body.innerHTML = '<button id="first">1</button><button id="second">2</button>';
    frames();
    expect(document.activeElement?.id).toBe('second');
  });

  it('берёт запасное место, когда основного нет', () => {
    document.body.innerHTML = '<button id="spare">Запасное</button>';
    aim(['#none', '#spare']);
    frames(1000);
    expect(document.activeElement?.id).not.toBe('spare');
    frames(1500);
    expect(document.activeElement?.id).toBe('spare');
  });
});
