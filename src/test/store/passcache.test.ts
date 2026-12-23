import { afterEach, describe, expect, it, vi } from 'vitest';
import { PASS_CACHE_KEY, dropPass, keptPass, rememberPass } from '../../store/passcache';

const doc = (id: string, size = 10) => ({ id, at: 1, data: 'x'.repeat(size) });

describe('сохранённые паспорта щитков', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(PASS_CACHE_KEY);
  });

  it('хранит три последних и обновляет запись на месте', () => {
    ['a', 'b', 'c', 'd'].forEach(id => rememberPass(doc(id)));
    expect(keptPass('a')).toBeNull();
    expect(keptPass('b')).toEqual(doc('b'));
    rememberPass(doc('b', 20));
    expect(keptPass('b')?.data).toHaveLength(20);
    expect(keptPass('c')).not.toBeNull();
    dropPass('b');
    expect(keptPass('b')).toBeNull();
  });

  it('не занимает больше отведённого места', () => {
    rememberPass(doc('a', 290_000));
    rememberPass(doc('b', 290_000));
    rememberPass(doc('c', 290_000));
    expect(keptPass('c')).not.toBeNull();
    expect(keptPass('b')).not.toBeNull();
    expect(keptPass('a')).toBeNull();
  });

  it('повреждённая запись и переполненное хранилище не мешают', () => {
    localStorage.setItem(PASS_CACHE_KEY, '{"a":');
    expect(keptPass('a')).toBeNull();
    localStorage.setItem(PASS_CACHE_KEY, '[null,{"id":1}]');
    expect(keptPass('a')).toBeNull();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect(() => rememberPass(doc('a'))).not.toThrow();
  });
});
