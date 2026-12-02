import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { deflateSync, strToU8, zipSync } from 'fflate';
import { App } from '../../ui/App';
import { SCHEMA } from '../../core/migrate';
import { SHARE_VERSION } from '../../core/share';
import { click, dlg, toastText } from './util';

vi.setConfig({ testTimeout: 60000 });

afterEach(() => {
  window.location.hash = '';
});

const b64 = (u: Uint8Array): string => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('links and files that the app must not open', () => {
  it('tells to reload the page for a link from a newer version', async () => {
    window.location.hash = '#p=' + SHARE_VERSION + b64(deflateSync(strToU8(JSON.stringify({ schema: SCHEMA + 1, name: 'Будущее', cfg: {}, lines: [] }))));
    render(<App />);
    await waitFor(() => expect(toastText()).toBe('Ссылка из более новой версии Ampli. Обновите страницу.'));
    expect(window.location.hash).toBe('');
    expect(document.body.textContent).not.toContain('Будущее');
  });

  it('refuses a price table with a far column instead of filling memory', async () => {
    render(<App />);
    click(document.querySelector('nav.tabs') as HTMLElement, /Отчёт/);
    fireEvent.click(within(dlg('Отчёт и спецификация')).getByRole('tab', { name: 'Смета' }));
    click(dlg('Отчёт и спецификация'), 'Где купить');
    const d = dlg('Где купить');
    const sheet = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="ZZZZZZ1" t="inlineStr"><is><t>Кабель</t></is></c></row></sheetData></worksheet>';
    const buf = zipSync({ 'xl/worksheets/sheet1.xml': strToU8(sheet) });
    const f = new File([buf], 'price.xlsx');
    Object.defineProperty(f, 'arrayBuffer', { value: () => Promise.resolve(buf.buffer.slice(0)) });
    const input = d.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [f], configurable: true });
    fireEvent.change(input);
    await waitFor(() => expect(toastText()).toContain('Таблица прайса слишком большая'));
  });
});
