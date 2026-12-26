import { allCalcs, allRows } from './boards';
import { appW } from './calc';
import { fmt, plural } from './format';
import { GROUND_RODS, RZ_MAX } from './house';
import { isHeat, IN_CABLE } from './norms';
import { spdName } from './protection';
import { buildSpec } from './spec';
import type { Calc } from './types';

export interface ClientNote {
  id: 'rcd' | 'lines' | 'cable' | 'heat' | 'vr' | 'spd' | 'afdd' | 'ground';
  title: string;
  text: string;
  item?: string;
}

const NONE: ReadonlySet<string> = new Set();

export function clientNotes(a: Calc, skip: ReadonlySet<string> = NONE): ClientNote[] {
  const uzos = allCalcs(a).flatMap(x => x.uzos);
  const rows = allRows(a).filter(x => !x.r.empty && x.r.In && x.r.S);
  if (!rows.length) return [];
  const out: ClientNote[] = [];
  const nU = uzos.length;
  const own = rows.filter(x => x.r.rcbo);
  if (nU + own.length) {
    const have = [
      ...(nU ? [nU + ' УЗО'] : []),
      ...(own.length ? [own.length + ' ' + plural(own.length, ['дифавтомат', 'дифавтомата', 'дифавтоматов'])] : [])
    ].join(' и ');
    const ten = rows.filter(x => x.r.ma === 10);
    const where = [
      ...(ten.some(x => x.l.wet) ? ['мокрых помещений'] : []),
      ...(ten.some(x => !x.l.wet && x.l.out) ? ['розеток на улице'] : [])
    ].join(' и ');
    out.push({
      id: 'rcd',
      title: 'Зачем УЗО и дифавтоматы',
      text: 'В щитке ' + have + '. Они отключают линию за доли секунды, если ток уходит через человека или повреждённую изоляцию. Обычный автомат такую утечку не замечает: он защищает кабель от перегрузки и короткого замыкания.'
        + (where ? ' Для ' + where + ' выбрана более чувствительная защита, 10 мА вместо 30 мА.' : '')
        + ' Основание: ТКП 339-2022, п. 4.3.18.5, и СН 4.04.01-2019, п. 16.3.13.'
    });
  }
  if (rows.length > 1) {
    out.push({
      id: 'lines',
      title: 'Почему столько линий и автоматов',
      text: 'В проекте ' + rows.length + ' ' + plural(rows.length, ['отдельная линия', 'отдельные линии', 'отдельных линий']) + ', у каждой свой автомат. Если на одной случится перегрузка или замыкание, её автомат отключится, а неисправность будет проще найти. Автомат и кабель каждой линии подобраны под её приборы.'
    });
  }
  if (rows.every(x => x.r.status !== 'bad')) {
    const sub = (id: string): number => rows.find(x => x.l.id === id)?.r.drop ?? 0;
    const worst = Math.max(...rows.map(x => x.r.drop + (x.l.board ? sub(x.l.board) : 0)));
    out.push({
      id: 'cable',
      title: 'Почему такой кабель',
      text: 'Сечение кабеля ' + IN_CABLE[a.c.grpCable] + ' подобрано так, чтобы он выдерживал ток своего автомата, а приборы в конце линии получали нормальное напряжение. Наибольшая потеря напряжения ' + fmt(worst, 1) + ' %, допустимо 3 % для света и 5 % для остальных линий (СН 4.04.01-2019, п. 9.14).'
    });
  }
  const heat = rows.filter(x => {
    const live = x.l.apps.filter(p => appW(p) > 0);
    return live.length > 0 && live.every(p => isHeat(p.name));
  });
  if (heat.length) {
    const names = [...new Set(heat.flatMap(x => x.l.apps.filter(p => appW(p) > 0).map(p => p.name.trim())))];
    out.push({
      id: 'heat',
      title: 'Почему отдельная линия для нагрева воды и отопления',
      text: 'На отдельных линиях: ' + names.join(', ') + '. Такие приборы долго работают на полной мощности, и отдельной линии для них требует СН 4.04.01-2019, п. 14.4.'
    });
  }
  const spec = buildSpec(a);
  const vr = spec.find(x => x.name.startsWith('Реле') && x.name.includes('напряжения'))?.name;
  if (a.c.vr && vr && !skip.has(vr)) {
    out.push({ id: 'vr', item: vr, title: 'Зачем реле напряжения', text: 'Реле отключит щиток при опасном скачке напряжения или обрыве нуля и включит снова, когда напряжение вернётся в норму. Так меньше риск потерять технику. Ставится по желанию.' });
  }
  const spd = spdName(a.c);
  if (a.c.spd && a.inIn && !skip.has(spd)) {
    out.push({ id: 'spd', item: spd, title: 'Зачем УЗИП', text: 'УЗИП снижает короткие импульсы напряжения при грозе и переключениях в сети, от которых страдает электроника. Полной защиты от прямого удара молнии оно не даёт.' });
  }
  const arcItems = spec.filter(x => x.name.startsWith('УЗДП'));
  const arc = arcItems.length > 0 && arcItems.every(x => skip.has(x.name)) ? 0 : rows.filter(x => x.r.arc).length;
  if (arc) {
    out.push({ id: 'afdd', title: 'Зачем УЗДП', text: 'УЗДП отключает линию при искрении в проводке, например в плохом контакте, и снижает риск пожара. Обычный автомат и УЗО искрение могут не заметить. В проекте ' + arc + ' ' + plural(arc, ['линия', 'линии', 'линий']) + ' с такой защитой. Нормы Беларуси для квартир УЗДП не требуют, ставится по желанию.' });
  }
  if (a.c.house) {
    out.push({ id: 'ground', title: 'Зачем контур заземления', text: 'Контур у дома отводит ток в землю при повреждении изоляции или обрыве нуля на линии. В проекте ' + GROUND_RODS + ' ' + plural(GROUND_RODS, ['электрод', 'электрода', 'электродов']) + ', их число уточняется замером: сопротивление должно быть не больше ' + RZ_MAX + ' Ом (ТКП 339-2022).' });
  }
  return out;
}

export const notesText = (list: ClientNote[]): string => list.map(x => x.title + '\n' + x.text).join('\n\n');
