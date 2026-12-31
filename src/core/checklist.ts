export type CheckGroupId = 'panel' | 'circuits' | 'rcd' | 'handover';

export interface CheckItem {
  id: string;
  group: CheckGroupId;
  title: string;
  hint: string;
  norm?: string;
  meas?: boolean;
  three?: true;
}

export interface CheckGroup {
  id: CheckGroupId;
  title: string;
}

export const CHECK_GROUPS: CheckGroup[] = [
  { id: 'panel', title: 'Щиток' },
  { id: 'circuits', title: 'Защитные проводники и изоляция' },
  { id: 'rcd', title: 'УЗО и дифавтоматы' },
  { id: 'handover', title: 'Сдача заказчику' }
];

export const CHECK_ITEMS: CheckItem[] = [
  { id: 'marks', group: 'panel', title: 'Маркировка групп', hint: 'Подписаны автоматы в щитке и кабели с обеих сторон.' },
  { id: 'terminals', group: 'panel', title: 'Затяжка клемм', hint: 'Все зажимы подтянуты моментом по паспорту аппаратов.' },
  { id: 'pe', group: 'circuits', title: 'Цепь PE и уравнивание потенциалов', hint: 'Защитные проводники непрерывны. Главные проводники уравнивания не меньше половины наибольшего PE, медь не менее 6 мм².', norm: 'ТКП 339-2022, п. 4.3.5.3 и п. 4.3.16.2 в ред. изм. № 1' },
  { id: 'zs', group: 'circuits', title: 'Замер петли фаза-нуль', hint: 'Измерен ток однофазного замыкания или сопротивление петли.', norm: 'ТКП 339-2022, п. 4.4.28.5', meas: true },
  { id: 'ins', group: 'circuits', title: 'Замер сопротивления изоляции', hint: 'Мегаомметр 1000 В, не менее 0,5 МОм.', norm: 'ТКП 339-2022, п. 4.4.26.1, табл. 4.4.46', meas: true },
  { id: 'rcdtest', group: 'rcd', title: 'Проверка УЗО кнопкой «Тест»', hint: 'Каждое УЗО и дифавтомат отключается по кнопке.' },
  { id: 'rcdtime', group: 'rcd', title: 'Ток и время срабатывания УЗО', hint: 'Измерено прибором. Общий тип, при любой уставке: не более 0,3 с при IΔn, 0,15 с при 2 IΔn, 0,04 с при 5 IΔn. Селективные типа S: 0,5, 0,2 и 0,15 с.', norm: 'ГОСТ IEC 61008-1 и ГОСТ IEC 61009-1, табл. 1', meas: true },
  { id: 'leak', group: 'rcd', title: 'Токи утечки групп', hint: 'Не более трети уставки УЗО.', norm: 'СН 4.04.01-2019, п. 16.3.7', meas: true },
  { id: 'phases', group: 'panel', title: 'Распределение по фазам', hint: 'Нагрузка по фазам близка к расчётной.', three: true },
  { id: 'docs', group: 'handover', title: 'Схема и протокол переданы заказчику', hint: 'Распечатаны схема щитка и протокол замеров.' }
];

export const checkItems = (three: boolean): CheckItem[] => CHECK_ITEMS.filter(i => three || !i.three);

export function progress(checks: Record<string, boolean> | undefined, three = true): { done: number; total: number } {
  const c = checks ?? {};
  const all = checkItems(three);
  return { done: all.filter(i => c[i.id]).length, total: all.length };
}

export function checkGroups(checks: Record<string, boolean> | undefined, three = true): (CheckGroup & { items: CheckItem[]; done: number })[] {
  const c = checks ?? {};
  return CHECK_GROUPS.map(g => {
    const items = checkItems(three).filter(i => i.group === g.id);
    return { ...g, items, done: items.filter(i => c[i.id]).length };
  });
}

export function nextCheck(checks: Record<string, boolean> | undefined, three = true): CheckItem | undefined {
  const c = checks ?? {};
  return checkGroups(checks, three).flatMap(g => g.items).find(i => !c[i.id]);
}
