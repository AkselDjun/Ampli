import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { CalcId } from '../core/calcs';
import { CALC_MAX, WIRE_SECTIONS, cableCalc, cableProject, currentOf, dropCalc, leakCalc, loopCalc, powerOf, wireCalc } from '../core/calcs';
import { SECTIONS, STD } from '../core/norms';
import { fmt, fs } from '../core/format';
import type { LineType } from '../core/types';

const num = (v: string): number => {
  const t = v.replace(/\s/g, '').replace(',', '.');
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
};

const upTo = (v: number, max: number): boolean => v > 0 && v <= max;

function Num({ label, value, onChange, unit, max, hint, zero }: { label: string; value: string; onChange: (v: string) => void; unit: string; max?: number; hint?: string; zero?: boolean }) {
  const id = useId();
  const n = num(value);
  const bad = value.trim() === '' ? '' : !Number.isFinite(n) ? 'Введите число' : n < 0 || (n === 0 && !zero) ? (zero ? 'Не меньше 0' : 'Больше 0') : max !== undefined && n > max ? 'Не больше ' + fmt(max, 0) + ' ' + unit : '';
  return (
    <div className="f">
      <label className="lbl" htmlFor={id}>{label}, {unit}</label>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={value} aria-invalid={bad ? true : undefined} aria-describedby={bad ? id + 'e' : hint ? id + 'h' : undefined} onChange={e => onChange(e.target.value)} />
      {bad ? <small id={id + 'e'} className="f-err">{bad}</small> : hint ? <small id={id + 'h'}>{hint}</small> : null}
    </div>
  );
}

function Pick<T extends string | number>({ label, value, items, onChange }: { label: string; value: T; items: [T, string][]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="f">
      <span className="lbl" id={id}>{label}</span>
      <div className="seg" role="radiogroup" aria-labelledby={id}>
        {items.map(([v, l]) => (
          <label key={String(v)}>
            <input type="radio" name={id} checked={v === value} onChange={() => onChange(v)} />
            <span>{l}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Sel({ label, value, items, onChange }: { label: string; value: number; items: [number, string][]; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="f">
      <label className="lbl" htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(Number(e.target.value))}>
        {items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

function Out({ ok, title, children }: { ok: boolean | null; title: string; children: ReactNode }) {
  return (
    <section className={'cp-out' + (ok === null ? '' : ok ? ' ok' : ' bad')} aria-live="polite" aria-label="Результат">
      {ok !== null && <span className={'pill ' + (ok ? 'ok' : 'bad')}>{ok ? 'Норма' : 'Нарушение'}</span>}
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Rows({ items }: { items: [string, ReactNode][] }) {
  return <dl className="cp-rows">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

const sections = SECTIONS.map(s => [s, fs(s) + ' мм²'] as [number, string]);
const PHASES: [string, string][] = [['1', '1 фаза · 230 В'], ['3', '3 фазы · 400 В']];

function CableCalc() {
  const [kw, setKw] = useState('3,5');
  const [len, setLen] = useState('20');
  const [kind, setKind] = useState<LineType>('socket');
  const [ph, setPh] = useState('1');
  const [method, setMethod] = useState<'wall' | 'open'>('wall');
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const x = { kw: num(kw), len: num(len), kind, three: ph === '3', method, cos: 1 };
  const valid = upTo(x.kw, CALC_MAX.kw) && upTo(x.len, CALC_MAX.len);
  const r = valid ? cableCalc(x) : null;
  const open = async () => {
    setBusy(true);
    try {
      const m = await import('../core/share');
      window.location.assign(new URL('../', window.location.href).href + '#p=' + m.packProject(cableProject(x)));
    } catch (e) {
      void e;
      setLost(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Num label="Мощность" unit="кВт" max={CALC_MAX.kw} value={kw} onChange={setKw} />
        <Num label="Длина до самой дальней точки" unit="м" max={CALC_MAX.len} value={len} onChange={setLen} />
        <Pick<LineType> label="Группа" value={kind} onChange={setKind} items={[['socket', 'Розетки'], ['light', 'Свет'], ['power', 'Силовая']]} />
        <Pick label="Питание" value={ph} onChange={setPh} items={PHASES} />
        <Pick<'wall' | 'open'> label="Прокладка" value={method} onChange={setMethod} items={[['wall', 'Скрытая'], ['open', 'Открытая']]} />
      </form>
      <Out ok={r ? r.status !== 'bad' : null} title={r && r.In ? 'Автомат ' + r.curve + r.In + ', кабель ' + (r.three ? '5' : '3') + '×' + fs(r.S ?? 0) + ' мм²' : r ? (r.I > STD[STD.length - 1] ? 'Ток ' + fmt(r.I, 1) + ' А больше ' + STD[STD.length - 1] + ' А' : 'Автомат и кабель не подобраны') : 'Введите мощность и длину'}>
        {r && r.In ? (
          <>
            <Rows items={[
              ['Ток группы', fmt(r.I, 1) + ' А'],
              ['Автомат', r.curve + r.In + ' А'],
              ['Сечение медной жилы', fs(r.S ?? 0) + ' мм²'],
              ['Потеря напряжения', fmt(r.drop, 2) + ' % из ' + fmt(r.limit, 1) + ' %'],
              ['Ток КЗ в конце линии', fmt(r.ik, 0) + ' А, нужно от ' + fmt(r.ikNeed, 0) + ' А']
            ]} />
            {r.notes.length > 0 && <ul className="cp-notes">{r.notes.map(n => <li key={n}>{n}</li>)}</ul>}
            <button className="btn primary" type="button" disabled={busy} onClick={open}>{busy ? 'Открываем…' : 'Собрать щиток по этому расчёту'}</button>
            {lost && <p role="alert">Не удалось передать расчёт в Ampli. Проверьте интернет и обновите страницу.</p>}
            <p className="cp-small">Откроется Ampli с этой группой: добавите остальные группы и получите щиток, схему и смету.</p>
          </>
        ) : r ? <p>{r.notes[0] ?? 'Не удалось подобрать автомат и кабель. Уменьшите мощность или разделите нагрузку на несколько групп.'}</p> : null}
      </Out>
    </div>
  );
}

function DropCalc() {
  const [kw, setKw] = useState('3');
  const [len, setLen] = useState('30');
  const [S, setS] = useState(2.5);
  const [ph, setPh] = useState('1');
  const [light, setLight] = useState('0');
  const valid = upTo(num(kw), CALC_MAX.dropKw) && upTo(num(len), CALC_MAX.dropLen);
  const r = valid ? dropCalc({ kw: num(kw), len: num(len), S, three: ph === '3', cos: 1, light: light === '1' }) : null;
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Num label="Мощность" unit="кВт" max={CALC_MAX.dropKw} value={kw} onChange={setKw} />
        <Num label="Длина линии" unit="м" max={CALC_MAX.dropLen} value={len} onChange={setLen} />
        <Sel label="Сечение медной жилы" value={S} onChange={setS} items={sections} />
        <Pick label="Питание" value={ph} onChange={setPh} items={PHASES} />
        <Pick label="Линия" value={light} onChange={setLight} items={[['0', 'Розетки, силовая'], ['1', 'Освещение']]} />
      </form>
      <Out ok={r ? r.ok : null} title={r ? 'Потеря ' + fmt(r.du, 2) + ' %: ' + (r.ok ? 'в норме' : 'больше нормы') : 'Введите мощность и длину'}>
        {r && (
          <Rows items={[
            ['Ток', fmt(r.I, 1) + ' А'],
            ['Потеря напряжения', fmt(r.du, 2) + ' %, ' + fmt(r.volts, 1) + ' В'],
            ['Допуск', fmt(r.limit, 2) + ' %'],
            ['Наименьшее сечение по потере', r.minS ? fs(r.minS) + ' мм²' : 'больше ' + fs(SECTIONS[SECTIONS.length - 1]) + ' мм², сократите длину']
          ]} />
        )}
      </Out>
    </div>
  );
}

function LoopCalc() {
  const [zs, setZs] = useState('0,3');
  const [len, setLen] = useState('25');
  const [S, setS] = useState(2.5);
  const [In, setIn] = useState(16);
  const [curve, setCurve] = useState<'B' | 'C' | 'D'>('C');
  const valid = upTo(num(zs), CALC_MAX.zs) && num(len) >= 0 && num(len) <= CALC_MAX.loopLen;
  const r = valid ? loopCalc({ zs: num(zs), len: num(len), S, In, curve }) : null;
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Num label="Петля фаза-нуль сети до щитка" unit="Ом" max={CALC_MAX.zs} value={zs} onChange={setZs} hint="Замер на вводе или данные энергоснабжающей организации" />
        <Num label="Длина линии" unit="м" zero max={CALC_MAX.loopLen} value={len} onChange={setLen} />
        <Sel label="Сечение медной жилы" value={S} onChange={setS} items={sections} />
        <Sel label="Номинал автомата" value={In} onChange={setIn} items={STD.map(i => [i, i + ' А'] as [number, string])} />
        <Pick<'B' | 'C' | 'D'> label="Кривая" value={curve} onChange={setCurve} items={[['B', 'B'], ['C', 'C'], ['D', 'D']]} />
      </form>
      <Out ok={r ? r.ok : null} title={r ? 'Ток КЗ ' + fmt(r.ik, 0) + ' А: ' + (r.ok ? 'автомат отключит мгновенно' : 'мало для мгновенного отключения') : 'Введите петлю и длину'}>
        {r && (
          <Rows items={[
            ['Сопротивление петли', fmt(r.z, 3) + ' Ом'],
            ['Ток однофазного КЗ', fmt(r.ik, 0) + ' А'],
            ['Нужно для ' + curve + In, 'от ' + fmt(r.need, 0) + ' А'],
            ['Наибольшая длина линии', r.maxLen !== null ? r.maxLen + ' м' : 'петля сети уже велика, замерьте её на вводе']
          ]} />
        )}
      </Out>
    </div>
  );
}

function PowerCalc() {
  const [dir, setDir] = useState('kw');
  const [v, setV] = useState('5');
  const [ph, setPh] = useState('1');
  const [cos, setCos] = useState('1');
  const three = ph === '3';
  const top = dir === 'kw' ? CALC_MAX.dropKw : CALC_MAX.amps;
  const ok = upTo(num(v), top) && num(cos) >= 0.3 && num(cos) <= 1;
  const out = ok ? (dir === 'kw' ? currentOf(num(v), three, num(cos)) : powerOf(num(v), three, num(cos))) : null;
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Pick label="Что известно" value={dir} onChange={setDir} items={[['kw', 'Мощность'], ['a', 'Ток']]} />
        <Num label={dir === 'kw' ? 'Мощность' : 'Ток'} unit={dir === 'kw' ? 'кВт' : 'А'} max={top} value={v} onChange={setV} />
        <Pick label="Питание" value={ph} onChange={setPh} items={PHASES} />
        <Num label="cos φ" unit="от 0,3 до 1" value={cos} onChange={setCos} hint="Нагреватели и лампы 1, двигатели и компрессоры около 0,8" />
      </form>
      <Out ok={null} title={out === null ? 'Введите значение и cos φ от 0,3 до 1' : dir === 'kw' ? 'Ток ' + fmt(out, 1) + ' А' : 'Мощность ' + fmt(out, 2) + ' кВт'}>
        {out !== null && <p>{three ? 'Три фазы 400 В' : 'Одна фаза 230 В'}, cos φ {fmt(num(cos), 2)}.{dir === 'kw' ? ' Автомат подбирайте не меньше этого тока с учётом сечения кабеля.' : ''}</p>}
      </Out>
    </div>
  );
}

function LeakCalc() {
  const [len, setLen] = useState('60');
  const [amps, setAmps] = useState('16');
  const [ma, setMa] = useState<10 | 30>(30);
  const valid = num(len) >= 0 && num(len) <= CALC_MAX.leakLen && num(amps) >= 0 && num(amps) <= CALC_MAX.leakAmps;
  const r = valid ? leakCalc({ len: num(len), amps: num(amps), ma }) : null;
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Num label="Длина кабеля под УЗО" unit="м" zero max={CALC_MAX.leakLen} value={len} onChange={setLen} />
        <Num label="Ток нагрузки под УЗО" unit="А" zero max={CALC_MAX.leakAmps} value={amps} onChange={setAmps} />
        <Pick<10 | 30> label="Уставка УЗО" value={ma} onChange={setMa} items={[[10, '10 мА'], [30, '30 мА']]} />
      </form>
      <Out ok={r ? r.ok : null} title={r ? 'Утечка около ' + fmt(r.est, 1) + ' мА: ' + (r.ok ? 'в пределах трети уставки' : 'больше трети уставки') : 'Введите длину и ток'}>
        {r && (
          <Rows items={[
            ['Оценка утечки', fmt(r.est, 1) + ' мА'],
            ['Предел', fmt(r.limit, 1) + ' мА, треть от ' + ma + ' мА'],
            ['Что делать', r.ok ? 'Одного УЗО достаточно' : 'Разделите линии на несколько УЗО']
          ]} />
        )}
      </Out>
    </div>
  );
}

const WIRE_SAY: Record<'ok' | 'tol' | 'low', string> = {
  ok: 'соответствует заявленному',
  tol: 'в пределах погрешности замера',
  low: 'меньше заявленного'
};

function WireCalc() {
  const [nom, setNom] = useState(2.5);
  const [kind, setKind] = useState('1');
  const [d, setD] = useState('1,78');
  const [n, setN] = useState('7');
  const [len, setLen] = useState('');
  const [ohm, setOhm] = useState('');
  const strands = kind === 'n';
  const count = strands ? num(n) : 1;
  const valid = upTo(num(d), CALC_MAX.d) && count >= 1 && count <= CALC_MAX.n;
  const r = valid ? wireCalc({ d: num(d), n: count, nom, len: num(len), ohm: num(ohm) }) : null;
  return (
    <div className="cp-calc">
      <form className="cp-in" onSubmit={e => e.preventDefault()}>
        <Sel label="Заявленное сечение" value={nom} onChange={setNom} items={WIRE_SECTIONS.map(x => [x, fs(x) + ' мм²'] as [number, string])} />
        <Pick label="Жила" value={kind} onChange={setKind} items={[['1', 'Однопроволочная'], ['n', 'Многопроволочная']]} />
        <Num label={strands ? 'Диаметр одной проволоки' : 'Диаметр жилы без изоляции'} unit="мм" max={CALC_MAX.d} value={d} onChange={setD} hint="Штангенциркулем или микрометром, в двух местах" />
        {strands && <Num label="Проволок в жиле" unit="шт" max={CALC_MAX.n} value={n} onChange={setN} />}
        <Num label="Длина отрезка для замера сопротивления" unit="м" value={len} onChange={setLen} hint="Необязательно: целая бухта или отрезок от 10 м" />
        <Num label="Сопротивление жилы" unit="Ом" value={ohm} onChange={setOhm} hint="Миллиомметром при температуре около 20 °C" />
      </form>
      <Out ok={r ? (r.rOk === false ? false : r.level !== 'low') : null} title={r ? 'Сечение ' + fmt(r.S, 2) + ' мм²: ' + WIRE_SAY[r.level] : 'Введите диаметр жилы'}>
        {r && (
          <>
            <Rows items={[
              ['Сечение по замеру', fmt(r.S, 2) + ' мм²'],
              ['Отличие от ' + fs(nom) + ' мм²', r.short > 0 ? 'меньше на ' + fmt(r.short, 1) + ' %' : 'не меньше заявленного'],
              ['Диаметр для ' + fs(nom) + ' мм²', fmt(r.dNom, 2) + ' мм' + (strands ? ' на проволоку' : '')],
              ['Сопротивление 1 км', r.rKm === null ? 'не измерено, предел ' + fmt(r.rMax, 2) + ' Ом' : fmt(r.rKm, 2) + ' Ом из ' + fmt(r.rMax, 2) + ' Ом: ' + (r.rOk ? 'в норме' : 'больше нормы')]
            ]} />
            <p className="cp-small">{r.rOk === false ? 'Жила не проходит по сопротивлению: такой кабель не соответствует заявленному сечению. Его допустимый ток меньше, автомат по таблице для ' + fs(nom) + ' мм² ставить нельзя.' : r.level === 'low' ? 'Похоже на заниженное сечение. Замерьте сопротивление жилы: по ГОСТ 22483-2012 сечение подтверждает именно оно.' : r.level === 'tol' ? 'Разница в пределах точности штангенциркуля. Если сомневаетесь, замерьте сопротивление жилы.' : 'Кабель похож на заявленный.'}</p>
          </>
        )}
      </Out>
    </div>
  );
}

export const CALCS: Record<CalcId, () => ReactNode> = {
  cable: CableCalc,
  drop: DropCalc,
  loop: LoopCalc,
  power: PowerCalc,
  leak: LeakCalc,
  wire: WireCalc
};
