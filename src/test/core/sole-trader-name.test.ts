import { expect, it } from 'vitest';
import { emptyProfile, execTitle } from '../../core/profile';

it('«Название для документов» у ИП печатается вместо «ИП» и ФИО', () => {
  const p = { ...emptyProfile(), kind: 'ip' as const, name: 'Токарев Илья Петрович' };
  expect(execTitle(p)).toBe('ИП Токарев Илья Петрович');
  expect(execTitle({ ...p, company: 'Электромонтаж Токарев' })).toBe('Электромонтаж Токарев');
});
