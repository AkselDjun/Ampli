import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentToast } from '../../ui/toast';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { App } from '../../ui/App';
import { EstimateView } from '../../ui/EstimateView';
import { ApprovalSheet } from '../../ui/ApprovalSheet';
import { PassFind } from '../../ui/PassFind';
import { OwnerView } from '../../ui/Passport';
import { OldObsList } from '../../ui/OldObs';
import { newProject, sampleProject } from '../../core/project';
import { sample } from '../../core/templates';
import { calcAll } from '../../core/calc';
import { APPROVE_PREFIX, packApproval } from '../../core/links';
import { checkReply, signReply } from '../../core/signcode';
import type { EstimateShare } from '../../core/links';
import type { Project } from '../../core/types';
import { KEY } from '../../store/storage';
import { LIB_KEY } from '../../store/lib';
import { click, dlg, isOpen, openMeas, toastText, wide, openProjects } from './util';
import { stored } from '../stored';

vi.setConfig({ testTimeout: 60000 });

afterEach(() => {
  window.location.hash = '';
});

const mine = (patch: Partial<Project> = {}): Project => ({ ...newProject({ ...sample(), sample: false }, 'Квартира Ивановых'), client: '', address: '', ...patch });

const seed = (p: Project) => localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));

const share = (p: Project, prices: Record<string, number>): EstimateShare => ({ p, prices, labor: { panel: 100 }, company: 'ИП Петров', contacts: '', at: 1_800_000_000_000, ref: p.id });

describe('estimate approval by the client', () => {
  it('lets the client drop an optional position and sends an approval link', async () => {
    const p = mine();
    const a = calcAll(p.lines, p.cfg, p);
    const p2 = { ...p, opt: ['w:panel'] };
    const prices = { ['Щиток на ' + a.size + ' мод.']: 10 };
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    render(<EstimateView data={share(p2, prices)} onClose={() => undefined} />);
    const v = document.querySelector('.est-view') as HTMLElement;
    const total = () => v.querySelector('.tot-all dd')?.textContent;
    const before = total();
    const box = within(v).getByRole('checkbox', { name: /В смете/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
    expect(total()).not.toBe(before);
    await act(async () => { click(v, 'Отправить согласование мастеру'); });
    const text = (write.mock.calls[0] as unknown as [string])[0];
    expect(text).toContain('без 1 позиции');
    expect(text).toContain(APPROVE_PREFIX);
  });

  it('writes the approval into the project it came from', async () => {
    const p = mine();
    seed(p);
    window.location.hash = APPROVE_PREFIX + packApproval({ ref: p.id, name: p.name, tier: 'safe', drop: ['w:panel'], total: 999, at: 1_800_000_000_000 });
    render(<App />);
    await waitFor(() => expect(isOpen('Заказчик согласовал смету')).toBe(true));
    const d = dlg('Заказчик согласовал смету');
    expect(d.textContent).toContain('вариант «Надёжный»');
    expect(d.textContent).not.toContain('panel');
    expect(d.textContent).toContain('Заказчик убрал 1 позицию');
    await act(async () => { click(d, 'Записать в проект'); });
    expect(toastText()).toContain('Смета согласована');
    const q = (await stored()).list.find(x => x.id === p.id)!;
    expect(q.deal?.tier).toBe('safe');
    expect(q.cfg.vr).toBe('on');
    expect(q.stage).toBe(1);
    expect(window.location.hash).not.toContain(APPROVE_PREFIX);
  });

  it('asks for the code and signs the approval with it', async () => {
    const p = { ...mine(), signCode: '048213' };
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    render(<EstimateView data={{ ...share(p, {}), code: true }} onClose={() => undefined} />);
    click(document.querySelector('.est-view') as HTMLElement, 'Отправить согласование мастеру');
    const d = dlg('Согласовать смету');
    fireEvent.change(within(d).getByLabelText('Код от мастера'), { target: { value: '048 213' } });
    await act(async () => { click(d, 'Отправить мастеру'); });
    await waitFor(() => expect(write).toHaveBeenCalled());
    const text = (write.mock.calls[0] as unknown as [string])[0];
    expect(text).not.toContain('048213');
    expect(await checkReply(p.id, '048213', text.slice(text.indexOf(APPROVE_PREFIX) + APPROVE_PREFIX.length))).toBe('ok');
  });

  it('keeps the code when the customer closes the share window and says what is left to do', async () => {
    const share1 = vi.fn(() => Promise.reject(new DOMException('no', 'AbortError')));
    Object.defineProperty(navigator, 'share', { value: share1, configurable: true });
    render(<EstimateView data={{ ...share({ ...mine(), signCode: '048213' }, {}), code: true }} onClose={() => undefined} />);
    const v = document.querySelector('.est-view') as HTMLElement;
    expect(v.textContent).toContain('ответ не приходит мастеру сам');
    click(v, 'Отправить согласование мастеру');
    const d = dlg('Согласовать смету');
    fireEvent.change(within(d).getByLabelText('Код от мастера'), { target: { value: '048213' } });
    await act(async () => { click(d, 'Отправить мастеру'); });
    await waitFor(() => expect(d.textContent).toContain('Сообщение мастеру не отправлено'));
    expect(v.textContent).not.toContain('Сообщение для мастера готово');
    share1.mockImplementation(() => Promise.resolve() as Promise<never>);
    await act(async () => { click(d, 'Отправить мастеру'); });
    await waitFor(() => expect(v.textContent).toContain('Сообщение для мастера готово'));
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });

  it('tells the master whether the approval came with the right code', async () => {
    const p = { ...mine(), signCode: '048213' };
    const a = { ref: p.id, name: p.name, tier: 'base' as const, drop: [], total: 1, at: 1 };
    const show = (text: string) => render(<ApprovalSheet approval={a} reply={{ text }} list={[p]} onApply={() => undefined} onClose={() => undefined} />);
    const good = show(await signReply(p.id, '048213', packApproval(a)));
    await waitFor(() => expect(dlg('Заказчик согласовал смету').textContent).toContain('Код подтверждён'));
    expect(within(dlg('Заказчик согласовал смету')).getByRole('button', { name: 'Записать в проект' })).toBeTruthy();
    good.unmount();
    const bad = show(await signReply(p.id, '048214', packApproval(a)));
    await waitFor(() => expect(dlg('Заказчик согласовал смету').textContent).toContain('Код не совпал'));
    bad.unmount();
    show(packApproval(a));
    await waitFor(() => expect(dlg('Заказчик согласовал смету').textContent).toContain('Согласовано без кода'));
    expect(within(dlg('Заказчик согласовал смету')).getByRole('button', { name: 'Записать без подтверждения' })).toBeTruthy();
  });

  it('says so when the project is not on this device', () => {
    render(<ApprovalSheet approval={{ ref: 'nope', name: 'Чужая', tier: 'base', drop: [], total: 1, at: 1 }} list={[mine()]} onApply={() => undefined} onClose={() => undefined} />);
    const d = dlg('Заказчик согласовал смету');
    expect(d.textContent).toContain('Проекта с этой сметой нет на этом устройстве');
    expect(within(d).queryByRole('button', { name: 'Записать в проект' })).toBeNull();
  });

  it('drops a broken approval link with a message', async () => {
    seed(mine());
    window.location.hash = APPROVE_PREFIX + '!!!';
    render(<App />);
    await waitFor(() => expect(toastText()).toContain('Ссылка повреждена'));
    expect(isOpen('Заказчик согласовал смету')).toBe(false);
  });
});

describe('documents tab', () => {
  const openDocs = () => {
    fireEvent.click(within(document.querySelector('nav.tabs') as HTMLElement).getByText(/Приёмка/));
    const d = dlg('Приёмка');
    fireEvent.click(within(d).getByRole('tab', { name: 'Документы', hidden: true }));
    return d;
  };

  it('lists what is missing before printing and takes the electrician there', async () => {
    wide(true);
    seed(mine());
    render(<App />);
    const d = openDocs();
    const card = d.querySelector('.kit-check') as HTMLElement;
    expect(card.querySelectorAll('.kit-gaps li:not(.kit-more)')).toHaveLength(3);
    fireEvent.click(within(card).getByRole('button', { name: /^Ещё \d+$/ }));
    expect(card.querySelector('.kit-more')).toBeNull();
    expect(card.textContent).toContain('Не указан заказчик');
    expect(card.textContent).toContain('Нет дат начала и окончания работ');
    fireEvent.click(within(card).getAllByRole('button', { name: 'Сроки работ' })[0]);
    expect((d.querySelector('#aStart')?.closest('details') as HTMLDetailsElement).open).toBe(true);
  });

  it('offers on-screen signatures and tape labels', () => {
    wide(true);
    seed(mine());
    render(<App />);
    const d = openDocs();
    const signs = d.querySelector('.signs-box') as HTMLElement;
    expect(signs.textContent).toContain('Заказчик');
    expect(signs.textContent).toContain('Исполнитель');
    fireEvent.click(within(signs).getAllByRole('button', { name: 'Подписать' })[0]);
    expect(isOpen('Подпись: заказчик')).toBe(true);
    const pad = dlg('Подпись: заказчик');
    fireEvent.click(within(pad).getByRole('button', { name: 'Сохранить подпись' }));
    expect(currentToast()?.text).toBe('Подписи ещё нет. Распишитесь в рамке');
    expect(isOpen('Подпись: заказчик')).toBe(true);
    const tape = d.querySelector('.tape-box') as HTMLElement;
    expect(tape.textContent).toMatch(/Скачать PNG · \d+ файл/);
    fireEvent.click(within(tape).getByRole('radio', { name: 'По аппаратам' }));
    expect(tape.textContent).toMatch(/Скачать PNG · \d+ файл/);
  });

  it('puts the signature from My data and offers my instruments for the protocol', () => {
    wide(true);
    seed(mine());
    localStorage.setItem(LIB_KEY, JSON.stringify({ brand: { name: 'Петров Пётр', sign: 'data:image/png;base64,QUJD', tools: [{ id: 't1', name: 'MI 3125 BT', serial: '123', until: '2099-01-01' }] } }));
    render(<App />);
    const d = openDocs();
    const signs = d.querySelector('.signs-box') as HTMLElement;
    fireEvent.click(within(signs).getByRole('button', { name: 'Моя подпись' }));
    expect(stored().list[0].signs?.master).toBe('data:image/png;base64,QUJD');
    expect(within(signs).queryByRole('button', { name: 'Моя подпись' })).toBeNull();
    openMeas();
    const opts = Array.from(dlg('Щиток').querySelectorAll('#pDevL option')).map(o => o.getAttribute('value'));
    expect(opts).toEqual(['MI 3125 BT, № 123, поверка до 01.01.2099']);
  });

  it('computes the periodic check date from the end of works', () => {
    wide(true);
    seed(mine({ acts: { start: '2026-01-10', end: '2026-02-01', warranty: 12, recheck: 3 } }));
    render(<App />);
    const d = openDocs();
    expect(d.textContent).toContain('01.02.2029');
    expect(within(d).getByRole('button', { name: 'Скопировать напоминание' })).toBeTruthy();
  });
});

describe('projects due for a check', () => {
  it('filters projects whose check date has come', () => {
    const due = mine({ name: 'Старый объект', acts: { start: '2020-01-10', end: '2020-02-01', warranty: 12, recheck: 3 } });
    const fresh = newProject({ ...sample(), sample: false }, 'Новый объект');
    localStorage.setItem(KEY, JSON.stringify({ cur: fresh.id, list: [fresh, due] }));
    wide(true);
    render(<App />);
    openProjects();
    const d = dlg('Проекты');
    expect(d.querySelectorAll('.pjh-open').length).toBe(2);
    expect(d.querySelector('.pjh-next-t.warn')?.textContent).toContain('Пора проверить, срок 01.02.2023');
    expect(d.querySelector('.pjh-kpi.warn')?.textContent).toContain('Старый объект');
    const chip = within(d).getByRole('button', { name: /^Пора проверить/ });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(Array.from(d.querySelectorAll('.pjh-name')).map(x => x.textContent)).toEqual(['Старый объект']);
  });
});

describe('passport search', () => {
  it('finds the breaker by appliance and lights it on the mini panel', () => {
    const p = sampleProject();
    const a = calcAll(p.lines, p.cfg, p);
    render(<PassFind a={a} />);
    const input = document.querySelector('.pp-find input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'чайник' } });
    expect(document.querySelector('.pp-find-n')?.textContent).toMatch(/Найдено: \d/);
    expect(document.querySelectorAll('.pp-cell.hit').length).toBeGreaterThan(0);
    fireEvent.change(input, { target: { value: 'зззз' } });
    expect(document.querySelector('.pp-find-n')?.textContent).toContain('Ничего не нашлось');
  });
});

describe('passport search in a house with a sub-panel', () => {
  it('shows both panels and jumps to the card of the found group', () => {
    const p = sampleProject();
    const feed = { ...p.lines[0], id: 'bath', name: 'Баня', type: 'power' as const, apps: [], feed: {}, len: 20 };
    const stove = { ...p.lines[0], id: 'stove', name: 'Каменка', type: 'power' as const, board: 'bath', zone: '', apps: [{ id: 's1', name: 'Электрокаменка', w: 6000, n: 1 }] };
    const q = { ...p, lines: [...p.lines, feed, stove] } as Project;
    render(<OwnerView project={q} onAdd={() => undefined} />);
    expect(Array.from(document.querySelectorAll('.pp-map-t')).map(x => x.textContent)).toEqual(['Главный щиток', 'Баня']);
    fireEvent.change(document.querySelector('.pp-find input') as HTMLInputElement, { target: { value: 'каменка' } });
    expect(document.querySelectorAll('.pp-map')[0].querySelectorAll('.hit')).toHaveLength(0);
    expect(document.querySelectorAll('.pp-map')[1].querySelectorAll('.hit')).toHaveLength(1);
    fireEvent.click(document.querySelector('.pp-hits button') as HTMLElement);
    expect(document.activeElement?.textContent).toContain('Каменка');
  });
});

describe('survey observations', () => {
  it('adds a preset and edits its level', () => {
    const p = mine();
    const sent: unknown[] = [];
    const { rerender } = render(<OldObsList p={p} dispatch={x => sent.push(x)} />);
    click(document.querySelector('.obs-pre') as HTMLElement, /Открытые токоведущие части/);
    expect(sent[0]).toEqual({ t: 'obsAdd', text: 'Открытые токоведущие части', lvl: 'now' });
    const q = { ...p, old: { metal: '', sec: 0, pe: '', net: '', panel: '', ins: '', age: '', signs: [], obs: [{ id: 'o1', where: '', text: 'Скрутка', lvl: 'fix' as const }] } } as Project;
    rerender(<OldObsList p={q} dispatch={x => sent.push(x)} />);
    fireEvent.change(document.querySelector('.obs-it select') as HTMLSelectElement, { target: { value: 'adv' } });
    expect(sent[sent.length - 1]).toEqual({ t: 'obsSet', id: 'o1', field: 'lvl', value: 'adv' });
  });
});
