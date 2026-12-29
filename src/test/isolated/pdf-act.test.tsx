import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { sampleProject } from '../../core/project';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PdfAct } from '../../ui/PdfAct';
import { currentToast, dismissToast } from '../../ui/toast';
import { boldFile, regFile } from '../pdffaces';

const saved = vi.hoisted(() => [] as { name: string; data: Uint8Array; type: string }[]);
vi.mock('../../ui/download', () => ({ download: (name: string, data: Uint8Array, type: string) => { saved.push({ name, data, type }); } }));

const p = { ...sampleProject(), name: 'Лесная 12/7' };
const a = calcAll(p.lines, p.cfg, p);
const onPrint = vi.fn();
const show = (modes: Parameters<typeof PdfAct>[0]['modes'] = ['estimate'], q = p) => <LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}><PdfAct p={q} a={a} modes={modes} onPrint={onPrint} /></LibContext.Provider>;
const touch = (share: (d: ShareData) => Promise<void>) => {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
};
const native = window.matchMedia;

beforeEach(() => {
  saved.length = 0;
  onPrint.mockReset();
  dismissToast();
  vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response((u.includes('700') ? boldFile : regFile) as BodyInit)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.matchMedia = native;
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});

describe('кнопка PDF', () => {
  it('без шрифта предлагает печать, а со связью следующая попытка удаётся', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    render(show());
    fireEvent.click(screen.getByRole('button', { name: 'Скачать PDF' }));
    await waitFor(() => expect(currentToast()?.text).toContain('Не удалось собрать PDF'));
    currentToast()?.run?.();
    expect(onPrint).toHaveBeenCalledWith('estimate');
    vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response((u.includes('700') ? boldFile : regFile) as BodyInit)));
    fireEvent.click(screen.getByRole('button', { name: 'Скачать PDF' }));
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  it('на компьютере сохраняет файл с понятным именем', async () => {
    render(show());
    fireEvent.click(screen.getByRole('button', { name: 'Скачать PDF' }));
    expect(screen.getByRole('button', { name: 'Готовим PDF…' }).getAttribute('aria-busy')).toBe('true');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].name).toBe('Смета Лесная 12 7.pdf');
    expect(new TextDecoder('latin1').decode(saved[0].data.slice(0, 8))).toBe('%PDF-1.7');
    expect(currentToast()?.text).toBe('PDF сохранён в загрузки');
    expect(document.querySelector('.printdoc')).toBeNull();
  });

  it('из списка собирает выбранный документ', async () => {
    render(show(['accept', 'proto']));
    fireEvent.click(screen.getByRole('button', { name: 'Скачать PDF' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Протокол замеров' }));
    await waitFor(() => expect(saved[0]?.name).toMatch(/^Протокол замеров/));
  });

  it('на телефоне открывает «Поделиться» с файлом', async () => {
    const share = vi.fn(() => Promise.resolve());
    touch(share);
    render(show());
    fireEvent.click(screen.getByRole('button', { name: 'Отправить PDF' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    const f = (share.mock.calls[0] as unknown as [{ files: File[] }])[0].files[0];
    expect([f.name, f.type]).toEqual(['Смета Лесная 12 7.pdf', 'application/pdf']);
    await waitFor(() => expect(currentToast()?.text).toBe('PDF передан'));
  });

  it('если браузер просит новое нажатие, показывает готовый файл и отправляет его', async () => {
    const share = vi.fn(() => Promise.resolve()).mockRejectedValueOnce(new DOMException('x', 'NotAllowedError'));
    touch(share);
    const { rerender } = render(show());
    fireEvent.click(screen.getByRole('button', { name: 'Отправить PDF' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Файл готов, отправить' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Отправить PDF' });
    share.mockRejectedValueOnce(new DOMException('x', 'NotAllowedError'));
    fireEvent.click(screen.getByRole('button', { name: 'Отправить PDF' }));
    await screen.findByRole('button', { name: 'Файл готов, отправить' });
    rerender(show(['estimate'], { ...p, client: 'Другой' }));
    expect(screen.queryByRole('button', { name: 'Файл готов, отправить' })).toBeNull();
  });

  it('закрытое меню отправки не считается ошибкой, а сбой отправки сохраняет файл', async () => {
    const share = vi.fn(() => Promise.reject(new DOMException('x', 'AbortError')));
    touch(share);
    render(show());
    fireEvent.click(screen.getByRole('button', { name: 'Отправить PDF' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await screen.findByRole('button', { name: 'Отправить PDF' });
    expect([currentToast(), saved.length]).toEqual([null, 0]);
    share.mockRejectedValueOnce(new DOMException('x', 'DataError'));
    fireEvent.click(screen.getByRole('button', { name: 'Отправить PDF' }));
    await waitFor(() => expect(saved).toHaveLength(1));
  });
});
