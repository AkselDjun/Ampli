import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { App } from '../../ui/App';
import { edTab, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

describe('фото, которое браузер не читает', () => {
  it('отклоняется с настоящей причиной, а не «не хватает места»', async () => {
    render(<App />);
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    fireEvent.click(document.querySelector('.rows .row') as HTMLElement);
    edTab('Замеры');
    const input = await waitFor(() => {
      const el = document.querySelector('[data-testid="photo-input-line"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    fireEvent.change(input, { target: { files: [new File(['%PDF-1.4'], 'schema.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect(toastText()).not.toBe(''));
    expect(toastText()).toContain('Не получилось открыть снимок');
  });
});
