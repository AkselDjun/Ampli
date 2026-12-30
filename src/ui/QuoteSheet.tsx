import { useId, useMemo, useState } from 'react';
import type { Project, Region } from '../core/types';
import type { Walls } from '../core/walls';
import { WALLS, isWalls } from '../core/walls';
import { REGIONS, isRegion } from '../core/market';
import { marketRegion, REF_AT } from '../core/refprices';
import { QUOTE_AREA, quote, quoteText, quoteTpl } from '../core/quote';
import { TPL_NAME } from '../core/templates';
import { fmt, plural } from '../core/format';
import { Err, Seg, Sheet, Tip, errAttrs } from './common';
import { fieldErr } from '../core/limits';
import { Button } from './kit';
import { Facts } from './Facts';
import { toast, toastOk } from './toast';
import '../styles/quote.css';
import '../styles/formrow.css';

const ROOMS: [string, string][] = [['0', 'Студия'], ['1', '1'], ['2', '2'], ['3', '3+']];

export function QuoteSheet({ open, onClose, p }: { open: boolean; onClose: () => void; p: Project }) {
  const uid = useId();
  const [house, setHouse] = useState(false);
  const [rooms, setRooms] = useState('2');
  const [area, setArea] = useState('');
  const [elec, setElec] = useState(true);
  const [walls, setWalls] = useState<Walls>('brick');
  const [demolish, setDemolish] = useState(false);
  const [region, setRegion] = useState<Region>(() => marketRegion(p.market, p.address));
  const tpl = quoteTpl(house, Number(rooms));
  const areaErr = fieldErr('quoteArea', area);
  const typed = areaErr ? NaN : parseFloat(area.replace(',', '.'));
  const input = { house, rooms: Number(rooms), area: typed, elec, walls, demolish, region };
  const q = useMemo(() => quote({ house, rooms: Number(rooms), area: typed, elec, walls, demolish, region }), [house, rooms, typed, elec, walls, demolish, region]);
  const copy = async () => {
    const text = quoteText(input, q);
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Текст скопирован. Отправьте его заказчику');
    } catch (e) {
      void e;
      toast(text);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Прикинуть цену"
      kind="dialog"
      footer={
        <>
          <span className="foot-st">Предварительно, до осмотра объекта</span>
          <Button variant="primary" onClick={copy}>Скопировать для заказчика</Button>
        </>
      }
    >
      <div className="qt">
        <p className="muted qt-lead">Вилка цены для первого разговора с заказчиком: материалы и работы по типовому проекту и ориентировочным ценам.<Tip label="Как считается">Ampli собирает типовой проект «{TPL_NAME[tpl]}», растягивает длины кабеля и число точек под площадь и считает спецификацию и работы по ориентировочным ценам на {REF_AT} с поправкой места объекта. Нижняя граница на 15 % ниже расчёта, верхняя на 20 % выше. Ваши цены здесь не используются.</Tip></p>
        <div className="np-row">
          <div className="np-f">
            <span className="lbl" id={uid + 'obj'}>Объект</span>
            <Seg<string> name={uid + 'obj'} labelledBy={uid + 'obj'} value={house ? 'house' : 'flat'} items={[['flat', 'Квартира'], ['house', 'Частный дом']]} onChange={v => setHouse(v === 'house')} />
          </div>
          <div className="np-f">
            <span className="lbl" id={uid + 'st'}>Плита</span>
            <Seg<string> name={uid + 'st'} labelledBy={uid + 'st'} value={elec ? 'elec' : 'gas'} items={[['elec', 'Электрическая'], ['gas', 'Газовая']]} onChange={v => setElec(v === 'elec')} />
          </div>
        </div>
        <div className="np-row">
          {!house && (
            <div className="np-f">
              <span className="lbl" id={uid + 'rm'}>Комнат</span>
              <Seg<string> name={uid + 'rm'} labelledBy={uid + 'rm'} value={rooms} items={ROOMS} onChange={setRooms} />
            </div>
          )}
          <div className="np-f">
            <label className="lbl" htmlFor={uid + 'ar'}>Площадь, м²</label>
            <input id={uid + 'ar'} type="text" inputMode="decimal" maxLength={6} autoComplete="off" placeholder={String(QUOTE_AREA[tpl])} {...errAttrs(areaErr, uid + 'are')} value={area} onChange={e => setArea(e.target.value)} />
            <Err e={areaErr} id={uid + 'are'} />
          </div>
        </div>
        <div className="np-row">
          <div className="np-f">
            <label className="lbl" htmlFor={uid + 'rg'}>Место объекта</label>
            <select id={uid + 'rg'} value={region} onChange={e => { if (isRegion(e.target.value)) setRegion(e.target.value); }}>
              {REGIONS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div className="np-f">
            <label className="lbl" htmlFor={uid + 'w'}>Стены</label>
            <select id={uid + 'w'} value={walls} onChange={e => { if (isWalls(e.target.value)) setWalls(e.target.value); }}>
              {WALLS.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
        </div>
        <label className="qt-dem">
          <input type="checkbox" checked={demolish} onChange={e => setDemolish(e.target.checked)} />
          <span>Демонтаж старой проводки</span>
        </label>
        <section className="box qt-res" aria-live="polite" aria-labelledby={uid + 'res'}>
          <h3 id={uid + 'res'} className="qt-h">Материалы и работы</h3>
          <p className="qt-sum"><span className="mono">{fmt(q.lo, 0)}</span> – <span className="mono">{fmt(q.hi, 0)}</span> BYN</p>
          <Facts items={[
            ['Материалы', '≈ ' + fmt(q.materials, 0) + ' BYN'],
            ['Работы', '≈ ' + fmt(q.works, 0) + ' BYN'],
            ['Розетки, выключатели, светильники', q.points + ' ' + plural(q.points, ['точка', 'точки', 'точек'])]
          ]} />
          <p className="muted qt-note">По типовому проекту «{TPL_NAME[tpl]}» на {fmt(q.area, 0)} м². Точная смета после расчёта щитка.</p>
        </section>
      </div>
    </Sheet>
  );
}
