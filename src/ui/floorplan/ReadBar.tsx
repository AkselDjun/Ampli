import type { Doubt } from '../../core/planread';
import type { GapKind } from '../../core/planpoints';
import { plural } from '../../core/format';
import { Button } from '../kit';
import type { ReadNote } from './usePlanReader';
import type { ReadStep } from './planReader';

const STEPS: [ReadStep, string][] = [['load', 'Открываем снимок'], ['find', 'Находим план'], ['flat', 'Выравниваем'], ['walls', 'Ищем стены, двери и окна'], ['signs', 'Читаем размеры и названия']];

const BAD: Record<Extract<ReadNote, { st: 'bad' }>['why'], string> = {
  none: 'План на снимке не нашёлся. Снимите лист целиком, без рук и предметов поверх, или обведите комнаты сами.',
  small: 'План на снимке слишком мелкий. Подойдите ближе, чтобы лист занял весь кадр, или приложите файл лучшего качества.',
  blur: 'Снимок размытый, стены не различить. Протрите камеру, наведите резкость на лист и переснимите.',
  dark: 'На снимке не хватает света или контраста. Переснимите у окна, без тени и бликов на листе.',
  net: 'Нет интернета, а чтение планов на это устройство ещё не загружено. Найдите стены, когда появится связь, или обведите комнаты сами.',
  fail: 'Не получилось прочитать снимок. Попробуйте ещё раз или обведите комнаты сами.'
};

const POOR: Partial<Record<keyof typeof BAD, string>> = {
  blur: 'Снимок нерезкий, поэтому стены могли найтись неточно.',
  small: 'План на снимке мелкий, поэтому размеры могли найтись неточно.'
};

export function doubtText(why: Doubt, gap?: GapKind): string {
  if (why === 'area') return 'Площадь не сходится с подписью на плане. Проверьте стены этой комнаты';
  if (why === 'size') return 'Размеры не сходятся с подписями на плане. Проверьте стены этой комнаты';
  if (why === 'open') return 'Стена комнаты видна не полностью, недостающая часть проведена прямо. Проверьте контур';
  if (why === 'pass') return 'На плане здесь нет стены, поэтому поставлен проход без двери. Проверьте место и ширину';
  return 'Проём виден нечётко. Проверьте, ' + (gap === 'win' ? 'окно ли это' : 'дверь ли это') + ', и ширину';
}

export function ReadBar({ note, left, at, why, onStop, onAgain, onImage, onNext, onOk, onClear }: {
  note: ReadNote;
  left: number;
  at: string;
  why: string;
  onStop: () => void;
  onAgain: () => void;
  onImage: () => void;
  onNext: () => void;
  onOk: () => void;
  onClear: () => void;
}) {
  if (note.st === 'run') {
    const n = STEPS.findIndex(([k]) => k === note.step);
    return (
      <div className="fp-read">
        <ol aria-hidden="true">
          {STEPS.map(([k, name], i) => <li key={k} data-st={i < n ? 'done' : i === n ? 'now' : undefined}>{name}</li>)}
        </ol>
        <span className="fp-read-t" role="status">Шаг {n + 1} из {STEPS.length}. {STEPS[n][1]}…</span>
        <Button size="sm" variant="quiet" onClick={onStop}>Остановить</Button>
      </div>
    );
  }
  if (note.st === 'bad') {
    return (
      <div className="fp-lost" role="status">
        <span>{BAD[note.why]}</span>
        <span className="fp-acts">
          {note.why === 'fail' || note.why === 'net' ? <Button size="sm" variant="tonal" onClick={onAgain}>Найти ещё раз</Button> : <Button size="sm" variant="tonal" onClick={onImage}>Заменить снимок</Button>}
          <Button size="sm" variant="quiet" onClick={onClear}>Обвести вручную</Button>
        </span>
      </div>
    );
  }
  if (!note.scale) return null;
  if (!left) return note.poor && POOR[note.poor] ? (
    <div className="fp-lost" role="status"><span>{POOR[note.poor]} Сверьте план со снимком.</span><Button size="sm" variant="quiet" onClick={onClear}>Понятно</Button></div>
  ) : null;
  return (
    <div className="fp-lost" role="status">
      <span>{at ? why + '.' : left + ' ' + plural(left, ['место', 'места', 'мест']) + ' на плане стоит проверить, ' + plural(left, ['оно отмечено', 'они отмечены', 'они отмечены']) + ' оранжевым.'}</span>
      <span className="fp-acts">
        {at && <Button size="sm" variant="tonal" onClick={onOk}>Здесь верно</Button>}
        {(!at || left > 1) && <Button size="sm" variant={at ? 'default' : 'tonal'} onClick={onNext}>{at ? 'Следующее' : 'Проверить'}</Button>}
        <Button size="sm" variant="quiet" onClick={onClear}>Скрыть отметки</Button>
      </span>
    </div>
  );
}
