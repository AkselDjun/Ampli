import { useMemo, useState } from 'react';
import type { Calc } from '../core/types';
import { COIL_SIZES, coilCount, coilPlan, coilText, coilTitle, cutLen, cutPieces, sameCuts } from '../core/coils';
import type { Piece } from '../core/coils';
import { screenNo } from '../core/format';
import { Seg, Tip } from './common';
import { Button } from './kit';
import { Empty } from './fields';
import { toast, toastOk } from './toast';

function Cuts({ items }: { items: Piece[] }) {
  return (
    <ul className="coil-cuts">
      {sameCuts(items).map((p, i) => (
        <li key={i}><span className="mono">{screenNo(p.no)}</span><span className="coil-nm">{p.name}</span><b className="mono">{cutLen(p)}</b></li>
      ))}
    </ul>
  );
}

export function CoilCuts({ a }: { a: Calc }) {
  const [size, setSize] = useState<number>(100);
  const list = useMemo(() => cutPieces(a), [a]);
  if (!list.length) return <Empty>Укажите длину групп с приборами, и здесь появится раскрой кабеля.</Empty>;
  const copy = async () => {
    const text = coilText(list, size);
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Раскрой скопирован');
    } catch (e) {
      void e;
      toast(text);
    }
  };
  return (
    <>
      <div className="shop-top">
        <h3 className="sec-t">Раскрой кабеля <Tip label="Как считается раскрой">Каждая линия и каждый отвод от коробки отрезаются целым куском с запасом 10 %, без соединений в стене. Сначала из бухты берутся длинные куски, остаток занимают короткие. Если бухта занята не больше чем наполовину, вместо неё предложен отрез. Бухты 50, 100 и 200 м взяты по практике продаж, уточните длину в магазине.</Tip></h3>
        <Button variant="tonal" size="sm" onClick={copy}>Скопировать раскрой</Button>
      </div>
      <div className="coil-size">
        <span className="lbl" id="coil-size">Длина бухты</span>
        <Seg<number> name="coil" labelledBy="coil-size" value={size} items={COIL_SIZES.map(x => [x, x + ' м'])} onChange={setSize} />
      </div>
      <ul className="shop-list">
        {list.map(({ cable, pieces }) => {
          const plan = coilPlan(pieces, size);
          const { coils, over } = plan;
          return (
            <li className="shop-i" key={cable}>
              <div className="shop-n"><b>{cable}</b><span className="muted">{coilCount(plan, size)}</span></div>
              {coils.map((c, i) => (
                <section className="coil" key={i} aria-label={cable + ', ' + coilTitle(c, i).toLowerCase()}>
                  <p className="coil-h"><b>{coilTitle(c, i)}</b>{!c.part && <span className="muted">остаток {c.left} м</span>}</p>
                  <Cuts items={c.cuts} />
                </section>
              ))}
              {over.length > 0 && (
                <section className="coil" aria-label={cable + ', длиннее бухты'}>
                  <p className="coil-h"><b>Длиннее бухты</b><span className="muted">купите отдельным куском</span></p>
                  <Cuts items={over} />
                </section>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
