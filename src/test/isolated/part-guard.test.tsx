import { Suspense } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stopHeldEnter } from '../../app/keyGuard';
import { PART_CRASH_TITLE } from '../../ui/PartGuard';
import { part } from '../../ui/parts';
import { currentToast } from '../../ui/toast';

let broken = true;
const load = async <P extends object>(quiet?: string) => {
  const X = part<P>(async () => () => {
    if (broken) throw new Error('boom');
    return <p>Раздел работает</p>;
  }, quiet);
  await act(async () => { await X.preload(); });
  return X;
};

beforeEach(() => {
  broken = true;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('a section that crashes', () => {
  it('leaves the rest of the screen alone and opens again', async () => {
    const X = await load();
    render(<><h1>Группы</h1><Suspense><X /></Suspense></>);
    expect(screen.getByRole('heading', { name: 'Группы' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(PART_CRASH_TITLE);
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Открыть ещё раз' }));
    expect(screen.getByText('Раздел работает')).toBeInTheDocument();
  });

  it('recovers by itself when it gets other data, not other handlers', async () => {
    const X = await load<{ id: string; onPick: () => void }>();
    const view = (id: string) => <Suspense><X id={id} onPick={() => undefined} /></Suspense>;
    const { rerender } = render(view('a'));
    broken = false;
    rerender(view('a'));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(view('b'));
    expect(screen.getByText('Раздел работает')).toBeInTheDocument();
  });

  it('shows a window that can be closed instead of a crashed window', async () => {
    const X = await load<{ open: boolean; onClose: () => void }>();
    const onClose = vi.fn();
    render(<Suspense><X open onClose={onClose} /></Suspense>);
    expect(screen.getByRole('dialog', { name: PART_CRASH_TITLE })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('prints nothing instead of an error card', async () => {
    const X = await load('Не напечаталось');
    const { container } = render(<Suspense><X /></Suspense>);
    expect(container).toBeEmptyDOMElement();
    expect(currentToast()?.text).toBe('Не напечаталось');
  });
});

describe('a held Enter key', () => {
  it('presses a button once and still works in text', () => {
    const run = (html: string, repeat: boolean) => {
      document.body.innerHTML = html;
      const e = new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true, bubbles: true });
      document.body.firstElementChild?.addEventListener('keydown', x => stopHeldEnter(x as KeyboardEvent));
      document.body.firstElementChild?.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(run('<button>Добавить</button>', true)).toBe(true);
    expect(run('<button>Добавить</button>', false)).toBe(false);
    expect(run('<textarea></textarea>', true)).toBe(false);
  });
});
