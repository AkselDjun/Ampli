import { describe, expect, it, vi } from 'vitest';
import { openReader } from '../../ui/planOcr';

const lib = vi.hoisted(() => ({ recognize: vi.fn(), setParameters: vi.fn(), terminate: vi.fn() }));
vi.mock('tesseract.js', () => ({ PSM: { SPARSE_TEXT: '11', SINGLE_BLOCK: '6' }, OEM: { LSTM_ONLY: 1 }, createWorker: vi.fn().mockResolvedValue(lib) }));

describe('чтение вырезанной комнаты', () => {
  it('отдаёт готовый снимок, а не холст, который браузер кодирует с задержкой до секунды', async () => {
    const cv = document.createElement('canvas');
    cv.width = 300;
    cv.height = 200;
    cv.toDataURL = () => 'data:image/png;base64,AAAA';
    lib.recognize.mockResolvedValue({ data: { blocks: [{ paragraphs: [{ lines: [{ words: [{ text: 'Кухня', bbox: { x0: 10, y0: 20, x1: 60, y1: 40 } }] }] }] }] } });
    const r = await openReader();
    const pass = await r.read(cv, true, 0);
    expect(lib.setParameters).toHaveBeenCalledWith({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' });
    expect(lib.recognize.mock.calls[0][0]).toBe('data:image/png;base64,AAAA');
    expect(pass).toEqual({ turn: 0, w: 300, h: 200, lines: [[{ t: 'Кухня', x: 10, y: 20, w: 50, h: 20 }]] });
    await r.read(cv, false, 0, '0123456789');
    expect(lib.setParameters).toHaveBeenLastCalledWith({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789' });
    r.close();
    expect(lib.terminate).toHaveBeenCalledTimes(1);
  });
});
