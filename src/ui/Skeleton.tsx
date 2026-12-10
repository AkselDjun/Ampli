import type { ReactNode } from 'react';
import { STAGES } from '../core/stage';

type W = 1 | 2 | 3 | 4 | 5 | 6;

const Bar = ({ w = 4, t = 'line' }: { w?: W; t?: 'line' | 'num' | 'cell' | 'field' | 'chip' | 'badge' }) => <i className={'sk sk-' + t + ' sk-w' + w} />;

const Row = ({ w }: { w: W }) => (
  <div className="sk-row">
    <Bar w={w} />
    <Bar t="field" />
  </div>
);

export function EditorSkeleton() {
  return (
    <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Редактор группы" aria-busy="true">
      <div className="ed sk-ed" aria-hidden="true">
        <div className="box ed-top sk-top">
          <div className="sk-head">
            <Bar t="badge" />
            <Bar w={5} t="num" />
          </div>
          <div className="sk-chips">
            <Bar t="chip" />
            <Bar t="chip" />
            <Bar w={3} />
          </div>
          <div className="sk-cells">
            {[2, 3, 2, 1, 3, 2].map((w, i) => (
              <div className="sk-c" key={i}>
                <Bar w={2} />
                <Bar w={w as W} t="cell" />
              </div>
            ))}
          </div>
        </div>
        <div className="ed-sec sk-set">
          <Row w={1} />
          <Row w={5} />
          <Row w={3} />
          <Row w={2} />
        </div>
        <div className="ed-sec sk-apps">
          <div className="sk-row"><Bar w={2} t="num" /><Bar w={1} /></div>
          <Bar w={4} />
          <div className="sk-fields"><Bar t="field" /><Bar t="field" /><Bar t="field" /></div>
          <Bar w={5} />
        </div>
      </div>
    </section>
  );
}

const Box = ({ h, w, kind, children }: { h: W; w: W; kind: string; children?: ReactNode }) => (
  <div className={'box sk-box sk-' + kind}>
    <div className="box-h"><Bar w={w} t="num" /><Bar w={1} /></div>
    <div className={'sk-body sk-h' + h}>{children}</div>
  </div>
);

const Kv = ({ n }: { n: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <div className="sk-kv" key={i}>
        <Bar w={(i % 3 + 3) as W} />
        <Bar w={i % 2 ? 1 : 2} />
      </div>
    ))}
  </>
);

export function SideSkeleton({ panel = false }: { panel?: boolean }) {
  return (
    <div className="sk-side" aria-hidden="true">
      <Box kind={panel ? 'panel-full' : 'panel'} h={panel ? 6 : 1} w={2}>
        <i className="sk sk-rail" />
        <i className="sk sk-rail" />
      </Box>
      <Box kind="sum" h={2} w={2}><Kv n={5} /></Box>
      {!panel && <Box kind="chk" h={3} w={2}><Kv n={5} /></Box>}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="home-sum sk-home" aria-hidden="true">
      <div className="hs-nums">
        {[4, 4, 3].map((w, i) => (
          <span className="hs-n" key={i}>
            <span className="hs-k"><Bar w={w as W} /></span>
            <b><Bar w={w as W} t="num" /></b>
          </span>
        ))}
        <span className="hs-of"><Bar w={6} /></span>
        <i className="sk sk-track" />
      </div>
    </div>
  );
}

export function StageSkeleton({ n, pill = false }: { n: number; pill?: boolean }) {
  const name = STAGES[n]?.name ?? '';
  if (pill) return <span className="stg-w sk-stg-w" aria-hidden="true"><span className="sk sk-pill">{name}</span></span>;
  return (
    <div className="stg sk-stg" aria-hidden="true">
      <span className="sk-stg-b"><Bar w={2} /></span>
      <span className="sk-stg-n"><Bar w={6} /></span>
    </div>
  );
}
