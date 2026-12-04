import { useId } from 'react';
import type { JSX } from 'react';
import type { Calc } from '../core/types';
import type { AsmWire, Core } from '../core/assembly';
import { assembly } from '../core/assembly';
import { fs, plural } from '../core/format';
import { Button, DataTable } from './kit';
import { Empty } from './fields';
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

const go = (id: string) => {
  const el = document.getElementById(id);
  if (!el) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  el.focus({ preventScroll: true });
};

export function AssemblyView({ a, print }: { a: Calc; print?: boolean }) {
  const uid = useId();
  const asm = assembly(a);
  if (!asm.rails.length) return <Empty className="rep-empty">Добавьте группу с приборами, и здесь появится порядок сборки щитка: монтажная схема, ряды, гребёнки, шины и подключение кабелей.</Empty>;
  const three = a.c.supply === 3;
  const nDev = asm.rails.reduce((n, r) => n + r.devs.length, 0);
  const nComb = asm.rails.reduce((n, r) => n + r.combs.length, 0);
  const nBus = asm.buses.reduce((n, b) => n + b.count, 0);
  const sid = (k: string) => uid + k;
  const part = (k: string, title: string, body: JSX.Element) => (
    <div id={sid(k)} className="asm-part" tabIndex={-1}>
      <h3 className="sec-t">{title}</h3>
      {body}
    </div>
  );
  const parts: [string, string][] = [['mnt', 'Монтажная схема'], ['rails', 'Ряды щитка'], ['bus', 'Шины N и PE'], ['wire', 'Перемычки'], ['lines', 'Подключение групп']];
  if (asm.notes.length) parts.push(['notes', 'Важно при сборке']);
  const main = (
    <>
      <div id={sid('mnt')} className="asm-part" tabIndex={-1}>
        <MountView a={a} print={print} />
      </div>
      {part('rails', 'Ряды щитка', (
        <>
          <p className="muted">Корпус на {a.size} мод.: {asm.rails.length} {plural(asm.rails.length, ['ряд', 'ряда', 'рядов'])} по {asm.rails[0].len} мод. Аппараты стоят слева направо, как на щитке.</p>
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
                    <b>Гребёнка {c.poles}</b> на {devWord(c.devs.length)} ({c.mods} мод.) от {c.from}: {c.devs.join(', ')}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </>
      ))}
      {part('bus', 'Шины N и PE', (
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
      ))}
      {part('wire', 'Перемычки', (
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
      ))}
      {part('lines', 'Подключение групп', (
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
      ))}
      {asm.notes.length > 0 && part('notes', 'Важно при сборке', (
        <ul className="asm-notes">
          {asm.notes.map(n => <li key={n}>{n}</li>)}
        </ul>
      ))}
    </>
  );
  if (print) return <div className="asm asm-print">{main}</div>;
  return (
    <div className="rep-grid asm-grid">
      <aside className="rep-side">
        <section className="box wk-prog rep-card" aria-labelledby={sid('sum')}>
          <div className="wk-prog-h">
            <h3 id={sid('sum')}>Состав щитка</h3>
            <span className="pill none">{a.size} мод.</span>
          </div>
          <dl className="rep-facts">
            <div><dt>Рядов</dt><dd>{asm.rails.length}</dd></div>
            <div><dt>Аппаратов</dt><dd>{nDev}</dd></div>
            <div><dt>Гребёнок</dt><dd>{nComb || 'нет'}</dd></div>
            <div><dt>Шин N и PE</dt><dd>{nBus}</dd></div>
            <div><dt>Перемычек</dt><dd>{asm.wires.length || 'нет'}</dd></div>
            <div><dt>Кабелей групп</dt><dd>{asm.lines.length}</dd></div>
          </dl>
          <nav className="asm-nav" aria-label="Разделы листа сборки">
            {parts.map(([k, t]) => <Button key={k} size="sm" variant="ghost" onClick={() => go(sid(k))}>{t}</Button>)}
          </nav>
        </section>
      </aside>
      <div className="rep-main asm">{main}</div>
    </div>
  );
}
