import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const reader = vi.hoisted(() => ({ warm: vi.fn() }));
vi.mock('../../ui/planOcr', () => ({ warmReader: reader.warm, OCR_MAX_SIDE: 2400 }));

import { NeedNet } from '../../ui/NeedNet';
import { DOWN_MS } from '../../ui/online';
import { LinkWait } from '../../ui/LinkWait';
import { SendText } from '../../ui/SendText';
import { ReaderBlock } from '../../ui/ReaderBlock';
import { pdfFail } from '../../ui/planPdf';
import { currentToast, dismissToast } from '../../ui/toast';

let line = true;
const net = (on: boolean) => act(() => {
  line = on;
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
});
const PDF = ['pdf.min.mjs', 'pdf.worker.min.mjs'];
const ALL = [...PDF, 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'rus.traineddata.gz', 'ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort.wasm.gz', 'plan.onnx.gz'];
let files: string[] = [];
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => {
  vi.useFakeTimers();
  line = true;
  files = [];
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => line);
  vi.stubGlobal('caches', { has: async () => true, open: async () => ({ keys: async () => files.map(f => ({ url: 'http://localhost/ocr/' + f })) }) });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })));
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: {} } });
  reader.warm.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  dismissToast();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('note at the place that needs the network', () => {
  it('appears only when the network is really gone and leaves at once when it is back', () => {
    render(<NeedNet>Сайты не откроются.</NeedNet>);
    expect(screen.getByRole('status').textContent).toBe('');
    net(false);
    expect(screen.getByRole('status').textContent).toBe('');
    net(true);
    act(() => { vi.advanceTimersByTime(DOWN_MS); });
    expect(screen.getByRole('status').textContent).toBe('');
    net(false);
    act(() => { vi.advanceTimersByTime(DOWN_MS); });
    expect(screen.getByRole('status').textContent).toBe('Нет интернета. Сайты не откроются.');
    net(true);
    expect(screen.getByRole('status').textContent).toBe('');
  });
  it('shows without a delay when the screen is opened offline', () => {
    line = false;
    render(<SendText id="m" text="Смета" onText={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Нет интернета. Скопируйте текст и отправьте его, когда появится связь.');
  });
});

describe('page opened by a link', () => {
  it('loads by itself when the network is back, but not after other failures', () => {
    const retry = vi.fn();
    const text = { title: 'Не удалось загрузить смету', text: 'Проверьте интернет.', retry: 'Загрузить ещё раз' };
    const { rerender } = render(<LinkWait wait="Загружаем" fail={text} onRetry={retry} onClose={vi.fn()} />);
    net(true);
    expect(retry).not.toHaveBeenCalled();
    rerender(<LinkWait wait="Загружаем" fail={{ ...text, net: true }} onRetry={retry} onClose={vi.fn()} />);
    net(true);
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('reading plans without the network', () => {
  it('is loaded in advance by a button', async () => {
    render(<ReaderBlock />);
    await settle();
    reader.warm.mockImplementation(async () => { files = ALL; });
    fireEvent.click(screen.getByRole('button', { name: /Загрузить/ }));
    await settle();
    expect(currentToast()?.tone).toBe('ok');
    expect(screen.getByText(/загружено и работает без интернета/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('keeps the button when loading was cut off', async () => {
    render(<ReaderBlock />);
    await settle();
    reader.warm.mockRejectedValue(new Error('net'));
    line = false;
    fireEvent.click(screen.getByRole('button', { name: /Загрузить/ }));
    await settle();
    expect(currentToast()?.text).toContain('Интернет пропал');
    line = true;
    fireEvent.click(screen.getByRole('button', { name: /Загрузить/ }));
    await settle();
    expect(currentToast()?.text).toContain('Попробуйте ещё раз');
  });
  it('offers no button offline or before the service worker controls the page', async () => {
    line = false;
    const { unmount } = render(<ReaderBlock />);
    await settle();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Загрузить можно, когда появится связь');
    unmount();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: null } });
    render(<ReaderBlock />);
    await settle();
    expect(screen.getByText(/загрузится при первом использовании/)).toBeInTheDocument();
  });
  it('loads panel reading and dictation as separate packs', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      files = [...files, url.split('/').pop()!];
      return Promise.resolve(new Response('x'));
    }));
    render(<><ReaderBlock what="panel" /><ReaderBlock what="voice" /></>);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Загрузить чтение щитка, около 13 МБ' }));
    await settle();
    expect(screen.getByText('Чтение щитка по фото загружено и работает без интернета.')).toBeInTheDocument();
    expect(files).toContain('panel-read.onnx.gz');
    expect(files).not.toContain('voice-sound.onnx.gz');
    fireEvent.click(screen.getByRole('button', { name: 'Загрузить диктовку, около 25 МБ' }));
    await settle();
    expect(screen.getByText('Распознавание диктовки загружено и работает без интернета.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('blames the network for a PDF only when its reader is missing', async () => {
    line = false;
    expect(await pdfFail('плана')).toContain('нужен интернет');
    files = PDF;
    expect(await pdfFail('плана')).toContain('защищён паролем');
    files = [];
    line = true;
    expect(await pdfFail('плана')).toContain('защищён паролем');
    vi.stubGlobal('caches', undefined);
    line = false;
    expect(await pdfFail('плана')).toContain('нужен интернет');
  });
});
