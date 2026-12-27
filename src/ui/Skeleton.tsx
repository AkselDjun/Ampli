import type { ReactNode } from 'react';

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
      <div className="box ed sk-ed" aria-hidden="true">
        <div className="sk-top">
          <div className="sk-head">
            <Bar t="badge" />
            <Bar w={5} t="num" />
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
        <div className="sk-tabs"><Bar w={1} /><Bar w={1} /><Bar w={1} /><Bar w={1} /></div>
        <div className="sk-set">
          <Row w={5} />
          <Row w={3} />
          <Row w={4} />
          <Row w={2} />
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

export function SideSkeleton() {
  return (
    <div className="sk-side" aria-hidden="true">
      <Box kind="panel" h={1} w={2}>
        <i className="sk sk-rail" />
        <i className="sk sk-rail" />
      </Box>
      <Box kind="sum" h={2} w={2}><Kv n={5} /></Box>
      <Box kind="chk" h={3} w={2}><Kv n={5} /></Box>
    </div>
  );
}

export function HomeSkeleton({ tall }: { tall: boolean }) {
  return (
    <div className="sk-home" aria-hidden="true">
      <i className={'sk sk-hc' + (tall ? ' tall' : '')} />
    </div>
  );
}

export function CockpitSkeleton() {
  return <div className="sk sk-cp" aria-hidden="true" />;
}

export function PageSkeleton({ whole }: { whole?: boolean }) {
  return (
    <div className={'sk-page' + (whole ? ' whole' : '')} role="status">
      <span className="vh">Открываем раздел…</span>
      <div className="sk-page-in" aria-hidden="true">
        <i className="sk sk-cp" />
        <div className="sk-page-g">
          <Box kind="sum" h={3} w={2}><Kv n={6} /></Box>
          <Box kind="sum" h={3} w={2}><Kv n={5} /></Box>
        </div>
      </div>
    </div>
  );
}

export function WaitPill() {
  return <p className="wait-pill" role="status">Открываем…</p>;
}
