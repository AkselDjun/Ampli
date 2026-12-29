import type { PartPointKind } from '../../core/partdata';

export const KIND: Record<PartPointKind, { one: string; many: string }> = {
  s: { one: 'Розетка', many: 'Розетки' },
  w: { one: 'Выключатель', many: 'Выключатели' },
  l: { one: 'Светильник', many: 'Светильники' },
  o: { one: 'Вывод под прибор', many: 'Выводы под приборы' }
};
