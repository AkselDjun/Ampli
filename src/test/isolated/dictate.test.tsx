import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

const v = vi.hoisted(() => {
  class VoiceError extends Error {
    readonly why: string;
    constructor(why: string) {
      super(why);
      this.why = why;
    }
  }
  return { VoiceError, TALK_MAX_S: 30, canTalk: vi.fn(() => true), talk: vi.fn(), warmVoice: vi.fn(), wordsFrom: vi.fn() };
});
vi.mock('../../ui/part/voice', () => v);
import { Dictate } from '../../ui/part/Dictate';
import { click } from '../ui/util';

const blob = new Blob(['a']);
let end: (b: Blob) => void;
const stop = vi.fn(() => end(blob));
const said = vi.fn();

const open = async () => {
  let view: ReturnType<typeof render> | undefined;
  await act(async () => { view = render(<Dictate onText={said} />); });
  return view as ReturnType<typeof render>;
};
const press = (name: string) => act(async () => { click(document.body, name); });
const status = () => screen.getAllByRole('status')[0].textContent;

beforeEach(() => {
  vi.clearAllMocks();
  v.canTalk.mockReturnValue(true);
  v.talk.mockImplementation(() => Promise.resolve({ done: new Promise<Blob>(ok => { end = ok; }), stop }));
  v.wordsFrom.mockResolvedValue('добавить розетку');
});

describe('диктовка', () => {
  it('без микрофона в браузере кнопки нет', async () => {
    v.canTalk.mockReturnValue(false);
    expect((await open()).container.innerHTML).toBe('');
  });

  it('до нажатия микрофон не включается, текст приходит после записи', async () => {
    await open();
    expect(v.talk).not.toHaveBeenCalled();
    expect(screen.getByText(/никуда не отправляется и не сохраняется/)).toBeTruthy();
    await press('Продиктовать');
    expect(status()).toContain('Слушаю');
    expect(said).not.toHaveBeenCalled();
    await press('Закончить диктовку');
    expect(v.wordsFrom).toHaveBeenCalledWith(blob, expect.any(AbortSignal));
    expect(said).toHaveBeenCalledWith('добавить розетку');
    expect(status()).toContain('Проверьте слова и числа');
  });

  it('отмена выключает микрофон и ничего не распознаёт', async () => {
    await open();
    await press('Продиктовать');
    await press('Отменить');
    expect(stop).toHaveBeenCalled();
    expect(v.wordsFrom).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Продиктовать' })).toBeTruthy();
  });

  it('уход с экрана выключает микрофон', async () => {
    const view = await open();
    await press('Продиктовать');
    await act(async () => { view.unmount(); });
    expect(stop).toHaveBeenCalled();
    expect(v.wordsFrom).not.toHaveBeenCalled();
  });

  it.each([['denied', 'Нет доступа к микрофону'], ['none', 'Микрофон не найден']])('ошибка %s объясняет, что делать', async (why, text) => {
    v.talk.mockRejectedValue(new v.VoiceError(why));
    await open();
    await press('Продиктовать');
    expect(status()).toContain(text);
    expect(screen.queryByRole('button', { name: 'Распознать ещё раз' })).toBeNull();
  });

  it('после сбоя ту же запись можно распознать ещё раз', async () => {
    v.wordsFrom.mockRejectedValueOnce(new v.VoiceError('fail'));
    await open();
    await press('Продиктовать');
    await press('Закончить диктовку');
    expect(status()).toContain('Не получилось распознать');
    await press('Распознать ещё раз');
    expect(v.talk).toHaveBeenCalledTimes(1);
    expect(said).toHaveBeenCalledWith('добавить розетку');
  });
});
