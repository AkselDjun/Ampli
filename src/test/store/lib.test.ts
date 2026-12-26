import { createElement } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LIB_KEY, emptyBrand, emptyLib, libReducer, loadLib, normLib, saveLib } from '../../store/lib';
import type { Lib } from '../../store/lib';
import { LibContext, useLib } from '../../store/LibContext';
import { defaultCfg, mkLine } from '../../core/templates';
import { emptyProfile } from '../../core/profile';

describe('normLib', () => {
  it('returns empty lib for non objects', () => {
    expect(normLib(null)).toEqual(emptyLib());
    expect(normLib('x')).toEqual(emptyLib());
    expect(normLib(5)).toEqual(emptyLib());
    expect(normLib({})).toEqual(emptyLib());
    expect(emptyBrand()).toEqual(emptyProfile());
  });
  it('ignores saved appliances from older versions', () => {
    expect(normLib({ apps: [{ id: 'k', name: 'n', tag: 'p', w: 1 }] })).toEqual(emptyLib());
  });
  it('filters and normalizes templates', () => {
    const cfg = defaultCfg();
    const l = normLib({
      templates: [null, { name: 1, lines: [], cfg }, { name: 'a', lines: 'x', cfg }, { name: 'a', lines: [] }, { id: 7, name: 'm'.repeat(90), lines: [], cfg }, { name: 'z', lines: [], cfg }]
    });
    expect(l.templates).toHaveLength(2);
    expect(l.templates[0].id).toBe('7');
    expect(l.templates[0].name).toHaveLength(60);
    expect(l.templates[1].id).toMatch(/^i[a-z0-9]+-[a-z0-9]+$/);
  });
  it('normalizes prices', () => {
    const l = normLib({ prices: { a: 5, b: '3,5', c: -1, d: 'x', e: 0, f: null } });
    expect(l.prices).toEqual({ a: 5, b: 3.5, e: 0 });
    expect(normLib({ prices: 5 }).prices).toEqual({});
  });
  it('normalizes brand', () => {
    const l = normLib({ brand: { company: 'ООО «Ток»', contacts: 'k'.repeat(200), signer: 's'.repeat(100), logo: 'data:image/png;base64,AAA' } });
    expect(l.brand.company).toBe('ООО «Ток»');
    expect(l.brand.kind).toBe('org');
    expect(l.brand.msg).toHaveLength(80);
    expect(l.brand.name).toHaveLength(80);
    expect(l.brand).not.toHaveProperty('logo');
    expect(normLib({ brand: { logo: 'http://x/y.png' } }).brand).toEqual(emptyBrand());
    expect(normLib({ brand: { logo: 5, company: null } }).brand).toEqual(emptyBrand());
    expect(normLib({ brand: 'x' }).brand).toEqual(emptyBrand());
  });
});

describe('loadLib and saveLib', () => {
  it('loads empty when nothing stored', () => {
    expect(loadLib()).toEqual(emptyLib());
  });
  it('round trips', () => {
    const l: Lib = { ...emptyLib(), prices: { a: 2 } };
    saveLib(l);
    expect(loadLib().prices).toEqual({ a: 2 });
    expect(localStorage.getItem(LIB_KEY)).toBeTruthy();
  });
  it('survives corrupt json and storage errors', () => {
    localStorage.setItem(LIB_KEY, '{x');
    expect(loadLib()).toEqual(emptyLib());
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveLib(emptyLib())).not.toThrow();
  });
});

describe('libReducer', () => {
  const base = emptyLib();
  it('adds a deep-copied template with default name', () => {
    const lines = [mkLine('a', 'socket', 5, [['x', 1, 1]])];
    const cfg = defaultCfg();
    const l = libReducer(base, { t: 'addTpl', name: '  ', cfg, lines });
    expect(l.templates[0].name).toBe('Мой шаблон');
    expect(l.templates[0].lines).toEqual(lines);
    expect(l.templates[0].lines).not.toBe(lines);
    expect(l.templates[0].lines[0]).not.toBe(lines[0]);
    expect(l.templates[0].cfg).not.toBe(cfg);
    const l2 = libReducer(l, { t: 'addTpl', name: 'N'.repeat(90), cfg, lines: [] });
    expect(l2.templates[1].name).toHaveLength(60);
    expect(libReducer(l2, { t: 'delTpl', id: l2.templates[0].id }).templates).toHaveLength(1);
  });
  it('sets, parses and removes prices', () => {
    let l = libReducer(base, { t: 'price', name: 'a', value: '12,5' });
    expect(l.prices).toEqual({ a: 12.5 });
    l = libReducer(l, { t: 'price', name: 'b', value: '0' });
    expect(l.prices).toEqual({ a: 12.5, b: 0 });
    l = libReducer(l, { t: 'price', name: 'a', value: '' });
    expect(l.prices).toEqual({ b: 0 });
    l = libReducer(l, { t: 'price', name: 'b', value: '-3' });
    expect(l.prices).toEqual({});
    l = libReducer(libReducer(l, { t: 'price', name: 'c', value: '1' }), { t: 'clearPrices' });
    expect(l.prices).toEqual({});
  });
  it('updates brand and fills only empty fields from the account', () => {
    let l = libReducer(base, { t: 'brand', field: 'company', value: 'ООО' });
    l = libReducer(l, { t: 'brand', field: 'phone', value: 'tel' });
    l = libReducer(l, { t: 'brand', field: 'name', value: 'Иванов ' });
    l = libReducer(l, { t: 'execKind', kind: 'org' });
    l = libReducer(l, { t: 'fromAccount', name: 'Другой Человек', email: 'ivan@mail.by', phone: '' });
    expect(l.brand).toEqual({ ...emptyProfile(), kind: 'org', company: 'ООО', phone: 'tel', name: 'Иванов ', email: 'ivan@mail.by' });
  });
  it('keeps the signature, stamp, instruments and defaults of my data', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';
    let l = libReducer(base, { t: 'brandImg', field: 'sign', value: PNG });
    l = libReducer(l, { t: 'brandImg', field: 'stamp', value: 'data:image/png;base64,S' });
    expect(libReducer(l, { t: 'brandImg', field: 'sign', value: 'data:image/svg+xml,x' })).toBe(l);
    expect(libReducer(l, { t: 'brandImg', field: 'stamp', value: 'http://x' })).toBe(l);
    expect([l.brand.sign, l.brand.stamp]).toEqual([PNG, 'data:image/png;base64,S']);
    l = libReducer(l, { t: 'brandNum', field: 'warranty', value: '500' });
    l = libReducer(l, { t: 'brandNum', field: 'recheck', value: '3' });
    expect([l.brand.warranty, l.brand.recheck]).toEqual([120, 3]);
    expect(libReducer(l, { t: 'brandNum', field: 'recheck', value: 'x' }).brand.recheck).toBe(0);
    l = libReducer(l, { t: 'toolAdd', name: 'MI 3125' });
    const id = l.brand.tools[0].id;
    l = libReducer(l, { t: 'toolSet', id, field: 'until', value: '2027-03-14' });
    l = libReducer(l, { t: 'toolSet', id, field: 'serial', value: 'z'.repeat(40) });
    expect(l.brand.tools[0]).toMatchObject({ name: 'MI 3125', serial: 'z'.repeat(30), until: '2027-03-14' });
    for (let i = 0; i < 12; i++) l = libReducer(l, { t: 'toolAdd' });
    expect(l.brand.tools).toHaveLength(10);
    l = libReducer(l, { t: 'toolDel', id });
    expect(l.brand.tools.find(t => t.id === id)).toBeUndefined();
  });
  it('ignores unknown actions', () => {
    expect(libReducer(base, { t: 'nope' } as never)).toBe(base);
  });
});

describe('LibContext', () => {
  it('provides defaults', () => {
    const { result } = renderHook(() => useLib());
    expect(result.current.lib).toEqual(emptyLib());
    expect(result.current.dispatch({ t: 'clearPrices' })).toBeUndefined();
  });
  it('provides a custom value', () => {
    const lib = { ...emptyLib(), prices: { a: 1 } };
    const dispatch = vi.fn();
    const wrapper = ({ children }: { children: React.ReactNode }) => createElement(LibContext.Provider, { value: { lib, dispatch } }, children);
    const { result } = renderHook(() => useLib(), { wrapper });
    expect(result.current.lib).toBe(lib);
    result.current.dispatch({ t: 'clearPrices' });
    expect(dispatch).toHaveBeenCalledWith({ t: 'clearPrices' });
  });
});

describe('project defaults and template names', () => {
  it('stores and clears defaults for new projects', () => {
    let l = libReducer(emptyLib(), { t: 'defs', key: 'prot', value: 'rcbo' });
    l = libReducer(l, { t: 'defs', key: 'margin', value: '1,25' });
    l = libReducer(l, { t: 'defs', key: 'grpCable', value: 'pvs' });
    expect(l.defs).toEqual({ prot: 'rcbo', margin: 1.25 });
    l = libReducer(l, { t: 'defs', key: 'prot', value: '' });
    expect(l.defs).toEqual({ margin: 1.25 });
    expect(normLib({ defs: { method: 'open', x: 1 } }).defs).toEqual({ method: 'open' });
  });

  it('renames a template and ignores an empty name', () => {
    let l = libReducer(emptyLib(), { t: 'addTpl', name: 'Однушка', cfg: defaultCfg(), lines: [mkLine('Свет', 'light', 10, [['Люстра', 100, 1]])] });
    const id = l.templates[0].id;
    l = libReducer(l, { t: 'renTpl', id, name: '  Однушка   с бойлером ' });
    expect(l.templates[0].name).toBe('Однушка с бойлером');
    expect(libReducer(l, { t: 'renTpl', id, name: '  ' })).toBe(l);
  });
});
