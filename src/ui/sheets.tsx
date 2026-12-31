import { useRef, useState } from 'react';
import type { Project } from '../core/types';
import type { Demos } from '../app/useDemos';
import { MAX_PROJECTS } from '../core/limits';
import { plural } from '../core/format';
import { backupText, exportBackup } from './download';
import { normProject, uniqName } from '../core/project';
import { isNewer } from '../core/migrate';
import type { Action } from '../store/reducer';
import { Err, errAttrs, Sheet } from './common';
import { toastBad, toastOk } from './toast';
import { saveProjectFile } from './projectFile';
import { PWA_ENABLED } from '../core/flags';
import { useLib } from '../store/LibContext';
import { libData, libEmpty, readLibFile } from '../store/libfile';
import { Button, Field } from './kit';
import { MAX_IMPORT_BYTES, fileLimit, importLimit, lastBackup, tooBigText, restorePhotos, validateBackup } from '../store/backup';
import { WrongPassword, isSealed, unseal } from '../store/seal';
import type { Sealed } from '../store/seal';
import { useNow } from './now';
import type { StageAct } from '../core/stage';
import { ProjectsHub } from './ProjectsHub';
import { AutoBackupSheet } from './parts';
import type { HubActions } from './ProjectsHub';
import type { TeamPlace } from './CloudSync';
import { ACCOUNT_ON } from './account';
import { IconPlus } from './Icons';

export function ProjectsSheet({
  open, onClose, state, p, dispatch, onLib, onNew, onBlank, demos, onAct, onEstimate, onNudge, onTeam, at
}: {
  at?: { id: string; n: number };
  open: boolean;
  onClose: () => void;
  state: { list: Project[]; cur: string };
  p: Project;
  dispatch: (a: Action) => void;
  onLib: () => void;
  onBlank: () => void;
  demos: Demos;
  onNew: () => void;
  onAct: (a: StageAct) => void;
  onEstimate: () => void;
  onNudge: (id: string) => void;
  onTeam?: (at: TeamPlace | null) => void;
}) {
  const { lib, dispatch: libDispatch } = useLib();
  const file = useRef<HTMLInputElement>(null);
  const [last, setLast] = useState(lastBackup);
  const [wasOpen, setWasOpen] = useState(open);
  const [locked, setLocked] = useState<Sealed | null>(null);
  const [unlock, setUnlock] = useState('');
  const [unlockErr, setUnlockErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLast(lastBackup());
    } else {
      setAuto(false);
      setLocked(null);
      setUnlock('');
      setUnlockErr(null);
    }
  }
  const note = (t: string, bad = false) => (bad ? toastBad(t) : toastOk(t));
  const exportFile = (x: Project = p) => saveProjectFile(x);
  const importText = async (text: string) => {
    const limit = importLimit(text);
    if (new Blob([text]).size > limit) {
      note(tooBigText(limit), true);
      return;
    }
    let o: unknown;
    try {
      o = JSON.parse(text);
    } catch (e) {
      void e;
      note('Файл не похож на проект Ampli', true);
      return;
    }
    if (!o || typeof o !== 'object') {
      note('Файл не похож на проект Ampli', true);
      return;
    }
    if (isSealed(o)) {
      setLocked(o);
      setUnlock('');
      setUnlockErr(null);
      window.setTimeout(() => document.getElementById('unlockPass')?.focus(), 0);
      return;
    }
    const list = (o as { list?: unknown }).list;
    const restore = (o as { kind?: unknown }).kind === 'backup';
    const arr: unknown[] = (Array.isArray(o) ? o : (Array.isArray(list) ? list : [o])).slice(0, MAX_PROJECTS);
    if (isNewer(o) || arr.some(isNewer)) {
      note('Файл из более новой версии Ampli. Обновите страницу', true);
      return;
    }
    if (restore) {
      try { validateBackup(o); } catch {
        note('Резервная копия повреждена или создана несовместимой версией', true);
        return;
      }
    }
    const parsed = arr.map(x => { try { return normProject(x, restore); } catch (e) { void e; return null; } }).filter((x): x is Project => !!x);
    const have = new Set(state.list.map(x => x.id));
    let added = restore ? parsed.filter(x => !have.has(x.id)) : parsed;
    if (!parsed.length) {
      note('В файле нет проекта Ampli', true);
      return;
    }
    const mine = restore ? readLibFile(o) : null;
    const takeLib = !!mine && libEmpty(lib) && !libEmpty(mine);
    if (!added.length) {
      if (takeLib && mine) {
        libDispatch({ t: 'replaceLib', lib: mine });
        note('Проекты из копии уже есть на этом устройстве, «Мои данные» восстановлены');
        return;
      }
      note('Все проекты из копии уже есть на этом устройстве');
      return;
    }
    try {
      if (restore) added = await restorePhotos(o, added);
    } catch (e) {
      void e;
      note('Фотографии из архива не удалось восстановить. Проекты не добавлены', true);
      return;
    }
    dispatch({ t: 'importProjects', projects: added });
    if (takeLib && mine) libDispatch({ t: 'replaceLib', lib: mine });
    note((restore ? 'Восстановлено проектов: ' : 'Добавлено проектов: ') + added.length + (takeLib ? ' и «Мои данные»' : '') + '. Открыт «' + uniqName([...state.list, ...added.slice(0, -1)].map(x => x.name), added[added.length - 1].name) + '»');
  };
  const openLocked = async () => {
    if (!locked || busy) return;
    if (!unlock) {
      setUnlockErr('Введите пароль');
      document.getElementById('unlockPass')?.focus();
      return;
    }
    setBusy(true);
    try {
      const text = await unseal(locked, unlock);
      setLocked(null);
      setUnlock('');
      setUnlockErr(null);
      await importText(text);
    } catch (e) {
      if (e instanceof WrongPassword) setUnlockErr('Пароль не подходит. Проверьте раскладку и регистр');
      else {
        setLocked(null);
        note('Файл повреждён или создан несовместимой версией', true);
      }
    } finally {
      setBusy(false);
    }
  };
  const readFile = (f: File) => {
    if (f.size <= MAX_IMPORT_BYTES) {
      load(f);
      return;
    }
    void fileLimit(f).catch(() => MAX_IMPORT_BYTES).then(limit => {
      if (f.size > limit) note(tooBigText(limit), true);
      else load(f);
    });
  };
  const load = (f: File) => {
    const rd = new FileReader();
    rd.onload = () => { void importText(String(rd.result)); };
    rd.onerror = () => note('Не удалось прочитать файл', true);
    rd.readAsText(f);
  };
  const [saving, setSaving] = useState(false);
  const backup = () => {
    if (saving) return;
    setSaving(true);
    void exportBackup(state.list, Date.now(), libData(lib)).then(done => {
      if (done) {
        setLast(lastBackup());
        note(backupText(done));
      } else note('Не удалось сохранить файл на этом устройстве', true);
    }).finally(() => setSaving(false));
  };
  const n = state.list.length;
  const now = useNow();
  const go: HubActions = {
    open: id => {
      const was = id === state.cur;
      dispatch({ t: 'openProject', id });
      onClose();
      if (!was) toastOk('Открыт проект: ' + (state.list.find(x => x.id === id)?.name || 'Без названия'));
    },
    act: a => onAct(a),
    link: id => {
      if (id !== state.cur) dispatch({ t: 'openProject', id });
      onEstimate();
    },
    nudge: onNudge,
    ...(ACCOUNT_ON && onTeam ? { team: onTeam } : {}),
    save: x => exportFile(x),
    tpl: x => { libDispatch({ t: 'addTpl', name: x.name || 'Мой шаблон', cfg: x.cfg, lines: x.lines, floor: x.floor, weak: x.weak }); note('Шаблон сохранён: ' + (x.name || 'Мой шаблон')); },
    file: () => file.current?.click(),
    drop: readFile,
    backup,
    saving,
    create: onNew,
    demos,
    blank: () => { onBlank(); onClose(); },
    lib: onLib,
    auto: PWA_ENABLED ? () => setAuto(true) : undefined
  };
  const unlockForm = locked && (
    <form className="meta-grid" aria-label="Файл защищён паролем" onSubmit={e => { e.preventDefault(); void openLocked(); }}>
      <Field id="unlockPass" label="Файл защищён паролем. Введите пароль" wide>
        <input id="unlockPass" type="password" autoComplete="current-password" maxLength={128} value={unlock} onChange={e => { setUnlock(e.target.value); setUnlockErr(null); }} {...errAttrs(unlockErr ? { msg: unlockErr, hard: true } : null, 'unlockErr')} />
        <Err e={unlockErr ? { msg: unlockErr, hard: true } : null} id="unlockErr" />
      </Field>
      <div className="data-row">
        <Button type="submit" variant="primary" busy={busy}>{busy ? 'Открываю…' : 'Открыть'}</Button>
        <Button variant="ghost" onClick={() => { setLocked(null); setUnlock(''); setUnlockErr(null); }}>Отмена</Button>
      </div>
    </form>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Проекты" tourId="projects" kind="page" name="projects" footer={(
      <>
        <span className="foot-st">{n} {plural(n, ['проект', 'проекта', 'проектов'])} на этом устройстве</span>
        <Button variant="primary" onClick={onNew}><IconPlus />Новый проект</Button>
      </>
    )} tip="Проекты хранятся в этом браузере. На другом устройстве они откроются через аккаунт, файл или ссылку. Раз в неделю сохраняйте резервную копию всех проектов.">
      <ProjectsHub list={state.list} cur={state.cur} now={now} last={last} dispatch={dispatch} go={go} at={at} />
      <input
        className="pj-file"
        ref={file}
        type="file"
        accept=".json,.txt,application/json,text/plain"
        tabIndex={-1}
        aria-hidden="true"
        onChange={e => {
          const f = e.target.files && e.target.files[0];
          if (f) readFile(f);
          e.target.value = '';
        }}
      />
      {PWA_ENABLED && open && auto && (
        <AutoBackupSheet open={auto} onClose={() => { setAuto(false); setLast(lastBackup()); }} list={state.list} onRestore={importText} />
      )}
      {open && (
        <Sheet open={!!locked} onClose={() => { setLocked(null); setUnlock(''); setUnlockErr(null); }} title="Открыть файл" kind="dialog">
          {unlockForm}
        </Sheet>
      )}
    </Sheet>
  );
}
