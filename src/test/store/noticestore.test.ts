import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_BOX } from '../../core/noticebox';
import { NOTICES_KEY, currentBox, editBox, forgetBox, subscribeBox } from '../../store/noticebox';
import { clearDevice } from '../../store/cleardevice';

beforeEach(() => {
  localStorage.clear();
  forgetBox();
});

describe('хранение уведомлений на устройстве', () => {
  it('настройки остаются после перезагрузки', () => {
    editBox(b => ({ ...b, off: ['stale'], quiet: { on: true, from: '20:00', to: '07:30' } }));
    forgetBox();
    expect(currentBox().off).toEqual(['stale']);
    expect(currentBox().quiet).toEqual({ on: true, from: '20:00', to: '07:30' });
  });

  it('испорченная запись не ломает список', () => {
    localStorage.setItem(NOTICES_KEY, '{oops');
    forgetBox();
    expect(currentBox()).toEqual(EMPTY_BOX);
  });

  it('правка в другой вкладке видна сразу', () => {
    const heard = vi.fn();
    const stop = subscribeBox(heard);
    localStorage.setItem(NOTICES_KEY, JSON.stringify({ ...currentBox(), off: ['old'] }));
    window.dispatchEvent(new StorageEvent('storage', { key: NOTICES_KEY }));
    expect(heard).toHaveBeenCalled();
    expect(currentBox().off).toEqual(['old']);
    stop();
  });

  it('уходит с устройства вместе с проектами', async () => {
    editBox(b => ({ ...b, off: ['old'] }));
    await clearDevice(false);
    expect(localStorage.getItem(NOTICES_KEY)).toBeNull();
  });
});
