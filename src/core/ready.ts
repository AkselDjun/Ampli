import type { Calc, Project } from './types';
import { protocolRows } from './protocol';
import { wallPhotos } from './traces';
import { plural } from './format';
import { execTitle, toolOf, toolState, unpValid } from './profile';
import { localDay, ruDate } from './acts';
import { actDatesErr, protoDateErr } from './limits';
import type { Profile } from './profile';

export type GapAct = 'brand' | 'meta' | 'proto' | 'meas' | 'acts' | 'signs';

export interface Gap {
  id: string;
  text: string;
  act: GapAct;
  hard: boolean;
}


const ACTS = ['hidden', 'accept'];
const SIGNED = ['hidden', 'accept', 'proto', 'old'];
const FOR_CLIENT = ['report', 'proto', 'hidden', 'accept', 'passport', 'old', 'a3'];

export function docsGaps(p: Project, a: Calc, brand: Profile, modes: readonly string[], now = Date.now()): Gap[] {
  const out: Gap[] = [];
  const any = (list: string[]) => modes.some(m => list.includes(m));
  if (any(FOR_CLIENT) && !p.client.trim()) out.push({ id: 'client', text: 'Не указан заказчик', act: 'meta', hard: false });
  if (any(FOR_CLIENT) && !p.address.trim()) out.push({ id: 'address', text: 'Не указан адрес объекта', act: 'meta', hard: false });
  if (any([...ACTS, 'proto', 'report', 'old']) && !execTitle(brand) && !p.author.trim()) out.push({ id: 'brand', text: 'Нет реквизитов исполнителя', act: 'brand', hard: false });
  else if (any(ACTS) && brand.kind !== 'self' && !unpValid(brand.unp)) out.push({ id: 'unp', text: 'Нет УНП исполнителя', act: 'brand', hard: false });
  if (modes.includes('proto')) {
    const rows = protocolRows(a);
    const left = rows.filter(r => r.verdict === 'none').length;
    const bad = rows.filter(r => r.verdict === 'bad').length;
    if (left) out.push({ id: 'meas', text: 'Без замеров ' + left + ' ' + plural(left, ['группа', 'группы', 'групп']) + ' из ' + rows.length, act: 'meas', hard: false });
    if (bad) out.push({ id: 'bad', text: 'Не соответствуют норме ' + bad + ' ' + plural(bad, ['группа', 'группы', 'групп']), act: 'meas', hard: true });
    const pe = protoDateErr(p.proto?.date, p.acts, localDay(now));
    if (!p.proto?.date) out.push({ id: 'pdate', text: 'Нет даты замеров', act: 'proto', hard: false });
    else if (pe) out.push({ id: 'pdbad', text: pe.msg.startsWith('Замеры') ? 'Дата замеров раньше начала работ' : pe.msg.startsWith('Дата позже') ? 'Дата замеров позже сегодняшней' : 'Неверная дата замеров', act: 'proto', hard: true });
    if (!p.proto?.device.trim()) out.push({ id: 'pdev', text: 'Не указан прибор и дата поверки', act: 'proto', hard: false });
    const tool = p.proto?.device ? toolOf(brand.tools, p.proto.device) : undefined;
    if (tool && toolState(tool, p.proto?.date || localDay(now)) === 'expired') out.push({ id: 'pver', text: 'Поверка прибора истекла ' + ruDate(tool.until), act: 'proto', hard: true });
  }
  if (any(ACTS) && (!p.acts?.start || !p.acts?.end)) out.push({ id: 'dates', text: 'Нет дат начала и окончания работ', act: 'acts', hard: false });
  const de = actDatesErr(p.acts);
  if (any(ACTS) && (de.start || de.end)) out.push({ id: 'dbad', text: (de.end ?? de.start)?.msg.startsWith('Окончание') ? 'Окончание работ раньше начала' : 'Неверная дата в сроках работ', act: 'acts', hard: true });
  if (modes.includes('accept') && !modes.includes('proto') && protocolRows(a).some(r => r.verdict === 'bad')) out.push({ id: 'bad', text: 'В протоколе есть группы, которые не соответствуют норме', act: 'meas', hard: true });
  if (modes.includes('hidden') && a.c.method === 'wall' && !wallPhotos(p.photos).some(ph => ph.traces?.length)) out.push({ id: 'walls', text: 'Нет фото трасс для приложения к акту скрытых работ', act: 'acts', hard: false });
  if (any(SIGNED)) {
    if (!p.signs?.client) out.push({ id: 'sclient', text: 'Заказчик ещё не расписался на экране', act: 'signs', hard: false });
    if (!p.signs?.master) out.push({ id: 'smaster', text: 'Нет вашей подписи на экране', act: 'signs', hard: false });
  }
  return out;
}
