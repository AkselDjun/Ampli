import { useEffect, useMemo, useState } from 'react';
import type { PassDoc } from '../core/cloudtypes';
import type { LiveAddress } from '../core/links';
import type { Project } from '../core/types';
import type { PassPage } from '../core/panelpass';
import { unpackPass } from '../core/panelpass';
import { openLive } from '../core/live';
import { NewerSchema } from '../core/migrate';
import { calcAll } from '../core/calc';
import { passportRows } from '../core/passport';
import { dfmt } from '../core/format';
import { openPort } from '../cloud/port';
import { dropPass, keptPass, rememberPass } from '../store/passcache';
import { ACCOUNT_ON } from './account';
import { CallMaster } from './CallMaster';
import { PassportBody } from './Passport';
import { WorkHistory } from './WorkHistory';
import { Button } from './kit';
import '../styles/client.css';

type Fail = 'closed' | 'offline' | 'broken' | 'newer';

const FAIL: Record<Fail, { title: string; text: string; retry: string }> = {
  closed: { title: 'Паспорт недоступен', text: 'Мастер закрыл доступ по этой ссылке или выдал паспорту новый адрес. Попросите у него новую ссылку или наклейку.', retry: '' },
  offline: { title: 'Не удалось загрузить паспорт', text: 'Проверьте интернет и загрузите ещё раз.', retry: 'Загрузить ещё раз' },
  broken: { title: 'Ссылка неполная', text: 'Отсканируйте QR-код ещё раз или скопируйте ссылку из сообщения мастера целиком.', retry: '' },
  newer: { title: 'Нужна новая версия Ampli', text: 'Обновите страницу, чтобы открыть этот паспорт.', retry: 'Обновить страницу' }
};

type Read = PassPage | 'broken' | 'newer';

async function read(pass: LiveAddress, doc: PassDoc): Promise<Read> {
  const text = await openLive(pass, 'pass', doc.data);
  if (text === null) return 'broken';
  try {
    return unpackPass(text) ?? 'broken';
  } catch (e) {
    if (e instanceof NewerSchema) return 'newer';
    throw e;
  }
}

function Page({ page, note, onClose }: { page: PassPage; note: string; onClose: (p?: Project) => void }) {
  const p = useMemo(() => ({ ...page.p, updated: page.at || page.p.updated }), [page]);
  const a = useMemo(() => calcAll(p.lines, p.cfg), [p]);
  const groups = useMemo(() => passportRows(a).map(r => r.no + ' ' + r.name + (r.room ? ', ' + r.room : '')), [a]);
  const where = p.address || p.name;
  useEffect(() => {
    const was = document.title;
    document.title = 'Паспорт щитка' + (where ? ': ' + where : '');
    return () => { document.title = was; };
  }, [where]);
  return (
    <main className="owner">
      <p className="pp-old" role="status">{note}</p>
      <PassportBody
        p={p}
        a={a}
        find
        top={<CallMaster page={page} groups={groups} />}
        tail={page.log.length > 0 && <><h2>История работ</h2><WorkHistory items={page.log} /></>}
      />
      <div className="owner-act">
        <Button variant="ghost" onClick={() => onClose(p)}>Открыть проект в Ampli</Button>
      </div>
    </main>
  );
}

export function PassView({ pass, own, onClose }: { pass: LiveAddress; own: boolean; onClose: (p?: Project) => void }) {
  const [page, setPage] = useState<PassPage | null>(null);
  const [fail, setFail] = useState<Fail | null>(ACCOUNT_ON ? null : 'closed');
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (!ACCOUNT_ON) return undefined;
    let on = true;
    const port = openPort();
    const show = async (doc: PassDoc): Promise<boolean> => {
      const x = await read(pass, doc).catch((): Read => 'broken');
      if (!on) return false;
      if (typeof x === 'string') {
        setFail(x);
        return false;
      }
      setPage(x);
      return true;
    };
    const load = async () => {
      const kept = keptPass(pass.id);
      if (kept) await show(kept);
      const r = await port.ask({ do: 'pass', id: pass.id });
      if (!on) return;
      if (!r.ok) {
        setFail('offline');
        return;
      }
      const doc = r.value as PassDoc | null;
      if (!doc) {
        dropPass(pass.id);
        setPage(null);
        setFail('closed');
        return;
      }
      if (!await show(doc)) return;
      setFail(null);
      if (!own) rememberPass(doc);
    };
    void load();
    return () => {
      on = false;
      port.close();
    };
  }, [pass, own, turn]);

  if (page) return <Page page={page} note={fail === 'offline' ? 'Нет связи с сервером. Показан сохранённый паспорт от ' + dfmt(page.at) + '.' : fail === 'newer' ? 'Мастер обновил паспорт. Обновите страницу, чтобы увидеть изменения.' : ''} onClose={onClose} />;
  const f = fail && FAIL[fail];
  const retry = () => {
    if (fail === 'newer') {
      window.location.reload();
      return;
    }
    setFail(null);
    setTurn(turn + 1);
  };
  return (
    <main className="owner">
      <div className="live-wait" role="status">
        <h1>{f ? f.title : 'Загружаем паспорт'}</h1>
        <p>{f ? f.text : 'Это займёт несколько секунд.'}</p>
        {f && (
          <div className="owner-act">
            {f.retry && <Button variant="primary" onClick={retry}>{f.retry}</Button>}
            <Button variant="ghost" onClick={() => onClose()}>Открыть Ampli</Button>
          </div>
        )}
      </div>
    </main>
  );
}
