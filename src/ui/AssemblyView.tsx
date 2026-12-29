import type { JSX } from 'react';
import type { Calc } from '../core/types';
import type { AsmWire, Assembly, Core } from '../core/assembly';
import { assembly } from '../core/assembly';
import { shieldCount } from '../core/calc';
import { fs, plural } from '../core/format';
import { DataTable } from './kit';
import { MountView } from './MountView';
import '../styles/assembly.css';

const SW: Record<Core, string> = { L: 'l1', L1: 'l1', L2: 'l2', L3: 'l3', N: 'n', PE: 'pe' };

function Cores({ w }: { w: AsmWire }) {
  return (
    <span className="asm-cores">
      {w.cores.map(x => (
        <span key={x.c} className="asm-core">
          <i className={'asm-sw sw-' + SW[x.c]} aria-hidden="true" />
          {x.c} {x.color}
        </span>
      ))}
    </span>
  );
}

const devWord = (n: number): string => n + ' ' + plural(n, ['аппарат', 'аппарата', 'аппаратов']);

export function AsmRails({ a, asm }: { a: Calc; asm: Assembly }) {
  return (
    <>
      <p className="muted">{shieldCount(a) > 1 ? 'Корпусов: ' + shieldCount(a) + ', каждый на ' + a.size : 'Корпус на ' + a.size} мод. Аппаратами занято {asm.rails.length} {plural(asm.rails.length, ['ряд', 'ряда', 'рядов'])} по {asm.rails[0].len} мод. Аппараты стоят слева направо, как на щитке.</p>
      <ol className="asm-rails">
        {asm.rails.map(r => (
          <li key={r.n} className="asm-rail">
            <div className="asm-rail-h"><b>Ряд {r.n}</b><span className="muted">занято {r.used} из {r.len} мод.</span></div>
            <ol className="asm-devs" aria-label={'Аппараты ряда ' + r.n}>
              {r.devs.map(d => (
                <li key={r.n + '-' + d.pos} className={'asm-dev k-' + d.kind} title={d.title}>
                  <b>{d.label}</b>
                  <span>{d.sub}</span>
                  <small>{d.pos}{d.mod > 1 ? '–' + (d.pos + d.mod - 1) : ''} мод.</small>
                </li>
              ))}
            </ol>
            {r.combs.map(c => (
              <p key={c.from + c.devs[0]} className="asm-comb">
                <b>Гребёнка {c.poles} {c.amps} А</b> на {devWord(c.devs.length)} ({c.mods} мод.) от {c.from}: {c.devs.join(', ')}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </>
  );
}

export function AsmBuses({ asm }: { asm: Assembly }) {
  return (
    <DataTable label="Шины N и PE" className="asm-bus" head={<><th>Шина</th><th>Питание</th><th>Подключить</th><th className="num">Отверстий</th></>}>
      {asm.buses.map(b => (
        <tr key={b.name}>
          <td className="c-t">{b.name}</td>
          <td className="c-m" data-k="Питание">{b.feed}</td>
          <td className="c-v">{b.terms.join(', ')}</td>
          <td className="num c-m" data-k="Отверстий">{b.count > 1 ? b.count + ' × ' : ''}{b.holes}<span className="dt-u"> ({b.terms.length} занято)</span></td>
        </tr>
      ))}
    </DataTable>
  );
}

export function AsmWires({ asm }: { asm: Assembly }) {
  return (
    <DataTable label="Перемычки в щитке" className="asm-wire" head={<><th>Откуда</th><th>Куда</th><th>Жилы</th><th className="num">Сечение</th></>}>
      {asm.wires.map((w, i) => (
        <tr key={i}>
          <td className="c-t">{w.from}</td>
          <td className="c-m" data-k="Куда">{w.to}</td>
          <td className="c-v"><Cores w={w} /></td>
          <td className="num c-m" data-k="Сечение">{fs(w.s)}<span className="dt-u"> мм²</span></td>
        </tr>
      ))}
    </DataTable>
  );
}

export function AsmLines({ a, asm }: { a: Calc; asm: Assembly }) {
  const three = a.c.supply === 3;
  return (
    <DataTable label="Подключение кабелей групп" className="asm-lines" head={<><th>Гр.</th><th>Название</th>{three && <th>Фаза</th>}<th>Аппарат</th><th>Кабель и жилы</th><th>N</th><th>PE</th><th>Наконечник</th></>}>
      {asm.lines.map(l => (
        <tr key={l.g}>
          <td className="mono c-k">{l.g}</td>
          <td className="c-t">{l.name}</td>
          {three && <td className="mono c-m" data-k="Фаза">{l.phase}</td>}
          <td className="mono c-m" data-k="Аппарат">{l.dev}, от {l.from}</td>
          <td className="c-v">{l.cable}: {l.cores}</td>
          <td className="c-m" data-k="N">{l.n}</td>
          <td className="c-m" data-k="PE">{l.pe}</td>
          <td className="mono c-m" data-k="Наконечник">{l.ferrule}</td>
        </tr>
      ))}
    </DataTable>
  );
}

export function AsmNotes({ asm }: { asm: Assembly }) {
  return (
    <ul className="asm-notes">
      {asm.notes.map(n => <li key={n}>{n}</li>)}
    </ul>
  );
}

export function AssemblyView({ a }: { a: Calc }) {
  const asm = assembly(a);
  if (!asm.rails.length) return null;
  const part = (title: string, body: JSX.Element) => (
    <div className="asm-part">
      <h3 className="sec-t">{title}</h3>
      {body}
    </div>
  );
  return (
    <div className="asm asm-print">
      <div className="asm-part"><MountView a={a} print /></div>
      {part('Ряды щитка', <AsmRails a={a} asm={asm} />)}
      {part('Шины N и PE', <AsmBuses asm={asm} />)}
      {part('Перемычки', <AsmWires asm={asm} />)}
      {part('Подключение групп', <AsmLines a={a} asm={asm} />)}
      {asm.notes.length > 0 && part('Важно при сборке', <AsmNotes asm={asm} />)}
    </div>
  );
}
