import { expect, it } from 'vitest';
import guide from '../../../docs/user-guide.md?raw';
import readme from '../../../README.md?raw';

const files = import.meta.glob<string>(['../../ui/**/*.{ts,tsx}', '../../app/**/*.{ts,tsx}', '../../core/**/*.ts'], { query: '?raw', import: 'default', eager: true });
const code = Object.values(files).join('\n');

it('names only buttons and sections that the product has', () => {
  const told: [string, string, string][] = [
    [readme, '«Тема и версия»', 'Тема и версия'],
    [readme, 'строка «Щиток · N мод.»', 'Щиток · '],
    [guide, '«+ Группа»', '+ Группа'],
    [guide, '«По сумме сметы»', 'По сумме сметы'],
    [guide, '«Вид и версия»', 'Вид и версия']
  ];
  expect(told.filter(([doc, words, label]) => doc.includes(words) && !code.includes(label)).map(x => x[1])).toEqual([]);
});
