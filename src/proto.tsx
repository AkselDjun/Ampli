import { useMemo, useReducer, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import { calcAll } from './core/calc';
import { sample } from './core/templates';
import { init, reducer } from './store/reducer';
import { Editor } from './ui/Editor';
import { VariantCtx } from './ui/LineLayout';
import type { Variant } from './ui/LineLayout';

const V: [Variant, string][] = [['table', 'Таблица с пояснениями'], ['cards', 'Три карточки'], ['nav', 'Разделы слева']];
const q = new URLSearchParams(location.search);
const s0 = sample();
const store = { cur: 'p', list: [{ id: 'p', name: 'Пример', updated: 1, ...s0 }] } as unknown as Parameters<typeof init>[0];

function Proto() {
  const [st, dispatch] = useReducer(reducer, store, s => ({ ...init(s), sel: s.list[0].lines.find(l => l.name === 'Розетки: кухня')?.id ?? null }));
  const [v, setV] = useState<Variant>((q.get('v') as Variant) || 'table');
  const [dark, setDark] = useState(q.get('t') === 'dark');
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const p = st.list[0];
  const a = useMemo(() => calcAll(p.lines, p.cfg), [p]);
  const i = Math.max(0, p.lines.findIndex(l => l.id === st.sel));
  const pick = (id: string) => dispatch({ t: 'select', id });
  return (
    <VariantCtx.Provider value={v}>
      <div className="px-bar" role="group" aria-label="Вариант вкладки">
        {V.map(([k, n]) => <button key={k} type="button" className="chip" aria-pressed={v === k} onClick={() => setV(k)}>{n}</button>)}
        <button type="button" className="chip" aria-pressed={dark} onClick={() => setDark(!dark)}>Тёмная тема</button>
      </div>
      <main className="px-main">
        <nav className="px-list" aria-label="Группы">{p.lines.map((l, n) => <button type="button" key={l.id} className="chip" aria-pressed={n === i} onClick={() => pick(l.id)}>{l.name}</button>)}</nav>
        <Editor l={p.lines[i]} idx={i} a={a} dispatch={dispatch} onPick={pick} onDelete={id => dispatch({ t: 'delLine', id })} photos={[]} />
      </main>
    </VariantCtx.Provider>
  );
}
createRoot(document.getElementById('root') as HTMLElement).render(<Proto />);
