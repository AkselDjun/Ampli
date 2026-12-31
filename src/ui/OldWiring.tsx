import '../styles/oldcard.css';
import { useId, useState } from 'react';
import type { Calc, OldSign, OldWiring, Project } from '../core/types';
import { OBS_LABEL, OLD_EMPTY, OLD_SIGNS, obsCounts, oldMaxBreaker, oldVerdict } from '../core/oldwire';
import type { Lvl, OldKey, OldMark, OldVerdict } from '../core/oldwire';
import type { Action } from '../store/reducer';
import { fmt, fs, plural, pn, screenNo } from '../core/format';
import { fieldErr } from '../core/limits';
import { ArmButton, Err, Seg, TabPanel, Tabs, errAttrs } from './common';
import { IconAlert, IconDone, IconWire } from './Icons';
import type { PrintMode } from './WorkSheet';
import { Button } from './kit';
import { OldObsList } from './OldObs';
import { CardRow, CardTile, SideCard } from './SideCard';
import { toastBack } from './toast';

type OldTab = 'look' | 'obs' | 'sum';

const MARK: Record<OldMark, string> = { keep: 'можно на старой линии', fix: 'после исправлений', stop: 'мала изоляция', new: 'новая линия' };
const ORDER: Record<Lvl, number> = { bad: 0, warn: 1, ok: 2 };
const METAL: Record<OldWiring['metal'], string> = { cu: 'Медь', al: 'Алюминий', '': 'Жилы групп' };
const PE: Record<OldWiring['pe'], string> = { yes: 'есть', no: 'нет', jumper: 'перемычка', '': '—' };

function Findings({ v }: { v: OldVerdict }) {
  const list = [...v.findings].sort((x, y) => ORDER[x.k] - ORDER[y.k]);
  return (
    <>
      <ul className="ow-list">
        {list.map(f => (
          <li key={f.id} className={'ow-f k-' + f.k}>
            {f.k === 'ok' ? <IconDone className="ow-i" /> : <IconAlert className="ow-i" />}
            <div>
              <b>{f.title}</b>
              <p>{screenNo(f.text)}</p>
              <small>{f.practice ? <span className="ow-pr">практика</span> : f.ref}</small>
            </div>
          </li>
        ))}
      </ul>
      {v.groups.length > 0 && (
        <section aria-labelledby="ow-gr-h">
          <h3 className="ow-h" id="ow-gr-h">Группы проекта на старой линии</h3>
          <ul className="ow-gr">
            {v.groups.map(g => (
              <li key={g.no} className={g.mark === 'keep' || g.mark === 'fix' ? 'ok' : 'bad'}>
                <span className="ow-no mono">{screenNo(g.no)}</span>
                <span className="ow-nm">{g.name}</span>
                <span className="ow-v">{MARK[g.mark]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="ow-note">Пометка «практика» означает совет без прямой нормы.</p>
    </>
  );
}

export function OldCard({ p, a, dispatch, onClose, onPrint, back, backTo }: {
  p: Project;
  a: Calc;
  dispatch: (x: Action) => void;
  onClose: () => void;
  onPrint: (m: PrintMode) => void;
  back?: () => void;
  backTo?: string;
}) {
  const [tab, setTab] = useState<OldTab>('look');
  const id = useId();
  const o = p.old ?? OLD_EMPTY;
  const v = oldVerdict(p.old, a);
  const started = v.status !== 'none';
  const insErr = fieldErr('ins', o.ins);
  const ageErr = fieldErr('age', o.age);
  const ins = o.ins === '' || insErr?.hard ? null : pn(o.ins, 0);
  const max = o.metal && o.sec ? oldMaxBreaker(o.metal, o.sec) : 0;
  const obs = obsCounts(o.obs);
  const nObs = o.obs?.length ?? 0;
  const fit = v.groups.filter(g => g.mark === 'keep' || g.mark === 'fix').length;
  const stop = v.groups.some(g => g.mark === 'stop');
  const bad = v.findings.filter(f => f.k === 'bad').length;
  const warn = v.findings.filter(f => f.k === 'warn').length;
  const sum = [bad ? bad + ' ' + plural(bad, ['замечание', 'замечания', 'замечаний']) : '', warn ? warn + ' ' + plural(warn, ['условие', 'условия', 'условий']) : ''].filter(Boolean).join(', ');
  const set = (field: OldKey) => (value: string | number) => dispatch({ t: 'old', field, value: String(value) });
  const seg = (field: OldKey, label: string, items: [string, string][], note?: string) => (
    <CardRow label={label} note={note && <small>{note}</small>}>
      <Seg<string> name={'ow-' + field} label={label} value={String(o[field])} items={items} onChange={set(field)} />
    </CardRow>
  );
  const num = (field: 'ins' | 'age', label: string, aria: string, note: string, err: ReturnType<typeof fieldErr>) => (
    <CardRow label={label} note={err ? <Err e={err} id={id + field} /> : <small>{note}</small>}>
      <input type="text" inputMode={field === 'ins' ? 'decimal' : 'numeric'} aria-label={aria} {...errAttrs(err, id + field)} value={o[field]} onChange={e => set(field)(e.target.value)} />
    </CardRow>
  );
  return (
    <SideCard
      title="Старая проводка"
      icon={<IconWire />}
      sub={started ? sum || 'Замечаний нет' : 'Что оставить и что заменить'}
      pill={<span className={'pill ' + v.status} role="status">{v.label}</span>}
      closeLabel="Закрыть старую проводку"
      onClose={onClose}
      back={back}
      backTo={backTo}
      className="owc"
    >
      <div className="ed-top">
        {started ? (
          <div className="ed-res">
            <CardTile main label={METAL[o.metal]} val={o.sec ? fs(o.sec) : '—'} unit={o.sec ? 'мм²' : undefined} />
            <CardTile main label="Автомат до" val={max ? String(max) : '—'} unit={max ? 'А' : undefined} />
            <CardTile label="Провод PE" val={PE[o.pe]} bad={o.pe === 'jumper'} sub="в розетках" />
            <CardTile label="Изоляция" val={ins === null ? '—' : fmt(ins, 2)} unit={ins === null ? undefined : 'МОм'} bad={ins !== null && ins < 0.5} sub="норма от 0,5 МОм" />
            <CardTile label="Старые линии" val={v.groups.length ? String(fit) : '—'} unit={v.groups.length ? 'из ' + v.groups.length : undefined} bad={stop} sub={stop ? 'изоляция меньше 0,5 МОм' : 'годятся по току'} />
            <CardTile label="Осмотр" val={String(nObs)} bad={obs.now > 0} sub={obs.now ? OBS_LABEL.now.toLowerCase() + ': ' + obs.now : plural(nObs, ['замечание', 'замечания', 'замечаний'])} />
          </div>
        ) : <p className="ed-empty">Ответьте на вопросы, и здесь появится вывод: что оставить, что заменить и какой автомат выдержит старая линия.</p>}
      </div>
      <Tabs scope="ow" label="Разделы обследования" cur={tab} onChange={x => setTab(x as OldTab)} items={[{ id: 'look', label: 'Осмотр' }, { id: 'obs', label: 'Замечания', n: nObs || undefined }, { id: 'sum', label: 'Вывод', n: bad + warn || undefined, dot: bad ? 'Есть что заменить' : undefined }]} />
      <TabPanel scope="ow" id="look" cur={tab}>
        <div className="ow-q">
          {seg('metal', 'Материал жил', [['', 'Не знаю'], ['cu', 'Медь'], ['al', 'Алюминий']])}
          {seg('sec', 'Сечение жил групп, мм²', [['0', 'Не знаю'], ['1.5', '1,5'], ['2.5', '2,5'], ['4', '4'], ['6', '6']])}
          {seg('pe', 'Третий провод PE в розетках', [['', 'Не знаю'], ['yes', 'Есть'], ['no', 'Нет'], ['jumper', 'Перемычка']], 'перемычка: контакт PE соединён с N')}
          {seg('net', 'Этажный щит', [['', 'Не знаю'], ['tncs', 'Есть PE'], ['tnc', 'Только PEN']])}
          <CardRow label="Щиток квартиры">
            <select aria-label="Щиток квартиры" value={o.panel} onChange={e => set('panel')(e.target.value)}>
              <option value="">Не знаю</option>
              <option value="fuse">Пробки</option>
              <option value="old">Старые автоматы</option>
              <option value="mod">Модульный</option>
            </select>
          </CardRow>
          {num('ins', 'Наименьшая изоляция', 'Наименьшая изоляция, МОм', 'МОм, по замеру мегаомметром', insErr)}
          {num('age', 'Возраст проводки', 'Возраст проводки, лет', 'лет, примерно', ageErr)}
          <fieldset className="ow-see">
            <legend className="ow-h">Что видно при осмотре</legend>
            {OLD_SIGNS.map(([sign, label]) => (
              <label key={sign} className="nc-r nc-ck">
                <span className="nc-t">{label}</span>
                <input type="checkbox" checked={o.signs.includes(sign)} onChange={e => dispatch({ t: 'oldSign', id: sign as OldSign, on: e.target.checked })} />
              </label>
            ))}
          </fieldset>
        </div>
      </TabPanel>
      <TabPanel scope="ow" id="obs" cur={tab}><OldObsList p={p} dispatch={dispatch} /></TabPanel>
      <TabPanel scope="ow" id="sum" cur={tab}>
        {started ? <Findings v={v} /> : <p className="ow-note">Вывод появится после первого ответа во вкладке «Осмотр».</p>}
      </TabPanel>
      {started && (
        <div className="ow-foot">
          <ArmButton variant="quiet" label="Очистить ответы" armedLabel="Очистить все ответы?" onRun={() => { dispatch({ t: 'oldReset' }); setTab('look'); toastBack('Ответы очищены', () => dispatch({ t: 'bringBack' })); }} />
          <Button variant="primary" onClick={() => onPrint('old')}>Печать заключения</Button>
        </div>
      )}
    </SideCard>
  );
}
