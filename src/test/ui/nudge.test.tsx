import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { App } from '../../ui/App';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { KEY } from '../../store/storage';
import { click, dlg, openProjects, wide } from './util';

vi.setConfig({ testTimeout: 60000 });

const DAY = 86_400_000;
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });
const seed = (days: number) => {
  const p = { ...newProject({ ...sample(), sample: false }, 'Дом Анны'), client: 'Анна', stage: 1, sent: { at: Date.now() - days * DAY, lines: [], total: 1500 } };
  localStorage.setItem(KEY, JSON.stringify({ cur: p.id, list: [p] }));
};

describe('напоминание о смете', () => {
  it('на главной зовёт напомнить, открывает готовый текст и запоминает отправку', async () => {
    wide(true);
    seed(5);
    render(<App />);
    await settle();
    const strip = document.querySelector('.cp') as HTMLElement;
    expect(strip.textContent).toContain('Смета без ответа 5 дней');
    click(strip, 'Напомнить');
    await settle();
    const d = dlg('Напомнить о смете');
    const text = d.querySelector('textarea') as HTMLTextAreaElement;
    expect(text.value).toContain('Здравствуйте, Анна!');
    expect(d.textContent).toContain('BYN');
    const viber = d.querySelector('.send-viber') as HTMLAnchorElement;
    expect(decodeURIComponent(viber.href)).toContain('Напоминаю о смете');
    viber.addEventListener('click', e => e.preventDefault());
    fireEvent.click(viber);
    await settle();
    expect(d.textContent).toContain('напомнили сегодня');
    click(d, 'Закрыть');
    await settle();
    expect(strip.textContent).not.toContain('Смета без ответа');
  });

  it('свежую смету не торопит', async () => {
    wide(true);
    seed(1);
    render(<App />);
    await settle();
    expect(document.querySelector('.cp')?.textContent).not.toContain('Напомнить');
  });

  it('в «Проектах» напоминает из карточки объекта', async () => {
    wide(true);
    seed(4);
    render(<App />);
    await settle();
    openProjects();
    await settle();
    const hub = dlg('Проекты');
    expect(hub.querySelector('.pjh-kpis')?.textContent).toContain('пора напомнить: 1');
    click(hub.querySelector('.pjh-next') as HTMLElement, 'Напомнить');
    await settle();
    expect(dlg('Напомнить о смете')).toBeTruthy();
  });
});
