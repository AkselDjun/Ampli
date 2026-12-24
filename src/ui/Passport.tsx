import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Calc, Project } from '../core/types';
import { calcAll } from '../core/calc';
import { dfmt, fmt } from '../core/format';
import { SCOPE_NOTE, TEST_NOTE, TRIP_STEPS, passportInput, passportRows, watts } from '../core/passport';
import { useNow } from './now';
import { Button } from './kit';
import { ownerUrl } from '../core/share';
import { qrFits } from '../core/qr';
import { Qr } from './Qr';
import { passId } from '../core/passfind';
import { PassFind } from './PassFind';
import { recheckDate, recheckIcs } from '../core/recheck';
import { ruDate } from '../core/acts';
import { download } from './download';
import { masterOf, passUrl, workHistory } from '../core/panelpass';
import { useLib } from '../store/LibContext';
import { WorkHistory } from './WorkHistory';

export function PassportBody({ p, a, qr, find, top, tail }: { p: Project; a: Calc; qr?: string; find?: boolean; top?: ReactNode; tail?: ReactNode }) {
  const now = useNow();
  const rows = passportRows(a);
  const inp = passportInput(a);
  const anyRcd = rows.some(r => r.rcd);
  const re = recheckDate(p);
  const ics = () => {
    const t = recheckIcs(p, Date.now());
    if (t) download('proverka-shchitka.ics', t, 'text/calendar;charset=utf-8');
  };
  return (
    <div className="pp">
      <h1>Паспорт электрощита</h1>
      <p className="pp-sub">{p.name || 'Без названия'}{p.address ? ', ' + p.address : ''}</p>
      <div className="pp-meta">
        {p.client && <div><span>Владелец: </span>{p.client}</div>}
        {p.author && <div><span>Исполнитель: </span>{p.author}</div>}
        <div><span>Дата: </span>{dfmt(p.updated || now)}</div>
      </div>
      <div className="pp-in">
        <b>{inp.text}</b>
        <span>Расчётная мощность {a.c.house ? 'дома' : 'квартиры'} {fmt(inp.pKw, 1)} кВт из выделенных {fmt(inp.allocKw, 1)} кВт</span>
      </div>
      {top}
      {find && rows.length > 0 && <PassFind a={a} />}
      <h2>Что на каком автомате</h2>
      <div className="pp-list">
        {rows.map(r => (
          <section className="pp-card" key={r.no} id={passId(r.no)} tabIndex={-1}>
            <header>
              <span className="pp-no">{r.no}</span>
              <b>{r.name}</b>
              <span className="pp-prot">{r.prot}</span>
            </header>
            {find ? <p className="pp-where">{r.room ? r.room + ', до' : 'До'} {watts(r.capW)}</p> : r.room && <p className="pp-where">{r.room}</p>}
            {!find && <p>Предельная нагрузка группы около {watts(r.capW)}.</p>}
            {find && r.heavy.length > 0 && <p>{r.heavy.map(h => h.name + ' ' + watts(h.watts)).join(', ')}</p>}
            {!find && r.heavy.length > 0 && <p>Самые мощные приборы: {r.heavy.map(h => h.name + ' ' + watts(h.watts)).join(', ')}.</p>}
            {r.together && <p className="pp-warn">Сумма мощностей приборов группы ({watts(r.totalW)}) больше предела. Не включайте одновременно: {r.together}.</p>}
          </section>
        ))}
      </div>
      <h2>Если автомат выключился</h2>
      <ol className="pp-steps">
        {TRIP_STEPS.map(s => <li key={s}>{s}</li>)}
      </ol>
      {anyRcd && <p className="pp-note">{TEST_NOTE}</p>}
      {re && (
        <div className="pp-re">
          <span>Плановая проверка щитка: <b>{ruDate(re)}</b>. Проверяют затяжку клемм, УЗО, изоляцию и петлю фаза-нуль.</span>
          {find && <Button size="sm" variant="tonal" onClick={ics}>Добавить в календарь</Button>}
        </div>
      )}
      {tail}
      {qr && qrFits(qr) && (
        <div className="pp-qr">
          <Qr text={qr} label="QR-код паспорта" />
          <span>Наведите камеру телефона, чтобы открыть этот паспорт на экране.</span>
        </div>
      )}
      {(p.signs?.master || p.signs?.client) && (
        <div className="pp-signs">
          {p.signs?.master && <div><span>Щиток смонтировал{p.author ? ', ' + p.author : ''}</span><img className="sig-img" src={p.signs.master} alt="Подпись исполнителя" /></div>}
          {p.signs?.client && <div><span>Паспорт получил{p.client ? ', ' + p.client : ''}</span><img className="sig-img" src={p.signs.client} alt="Подпись владельца" /></div>}
        </div>
      )}
      <p className="pp-note">{SCOPE_NOTE}</p>
    </div>
  );
}

export function PassportDoc({ p, a }: { p: Project; a: Calc }) {
  const { pass } = p;
  const qr = useMemo(() => (pass ? passUrl(pass, window.location.href) : ownerUrl(p, window.location.href)), [p, pass]);
  const log = workHistory(p, a);
  return <PassportBody p={p} a={a} qr={qr} tail={log.length > 0 && <><h2>История работ</h2><WorkHistory items={log} /></>} />;
}

export function DoorSticker({ p }: { p: Project }) {
  const { lib } = useLib();
  if (!p.pass) return null;
  const { name, phone } = masterOf(lib.brand);
  return (
    <div className="door">
      <Qr text={passUrl(p.pass, window.location.href)} label="QR-код паспорта" />
      <div>
        <b>Паспорт электрощита</b>
        <p>Наведите камеру телефона: какой автомат за что отвечает, что делать, если он выключился, и вызов мастера.</p>
        {(name || phone) && <p className="door-m">{name && <span>{name}</span>}{phone && <span>{phone}</span>}</p>}
      </div>
    </div>
  );
}

export function OwnerView({ project, onAdd }: { project: Project; onAdd: () => void }) {
  const a = useMemo(() => calcAll(project.lines, project.cfg), [project]);
  return (
    <main className="owner">
      <PassportBody p={project} a={a} find />
      <div className="owner-act">
        <Button variant="ghost" onClick={onAdd}>Открыть проект в Ampli</Button>
      </div>
    </main>
  );
}
