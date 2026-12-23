import type { MineDoc, PushItem } from '../core/cloudtypes';
import { CLOUD_MAX_BYTES } from '../core/cloudsync';
import { SCHEMA } from '../core/migrate';
import { emptyLib } from '../store/lib';
import type { Lib, LibAction } from '../store/lib';
import { libEmpty } from '../store/libfile';
import { cloudData, markImages } from '../store/libmerge';
import type { Images } from '../store/libmerge';
import { freshLibCloud } from '../store/libcloud';
import type { LibCloud } from '../store/libcloud';
import type { Port } from './port';

export type LibPhase = 'ok' | 'ask' | 'big' | 'newer' | 'error';

export interface LibShelf {
  lib: Lib;
  state: LibCloud;
}

export interface LibIo {
  read: () => LibCloud | null;
  save: (s: LibCloud) => void;
  current: () => Lib;
  put: (a: LibAction) => Promise<void>;
  allowed: () => boolean;
  agree: () => void;
  getShelf: (uid: string) => Promise<LibShelf | null>;
  putShelf: (uid: string, s: LibShelf) => Promise<void>;
  now: () => number;
}

const ROUNDS = 4;

export async function arrangeLib(uid: string, io: LibIo): Promise<void> {
  const was = io.read();
  if (was?.uid === uid) return;
  if (!was) {
    io.save(freshLibCloud(uid));
    return;
  }
  const mine = await io.getShelf(uid);
  await io.putShelf(was.uid, { lib: io.current(), state: was });
  await io.put({ t: 'replaceLib', lib: mine?.lib ?? emptyLib() });
  io.save(mine?.state ?? freshLibCloud(uid));
}

class Refused extends Error {}

const parse = (text: string): Partial<Images> => {
  try {
    return JSON.parse(text) as Partial<Images>;
  } catch (e) {
    void e;
    return {};
  }
};

const picture = (v: unknown): string => (typeof v === 'string' ? v : '');

const readable = (text: string): boolean => {
  try {
    const o: unknown = JSON.parse(text);
    return !!o && typeof o === 'object';
  } catch (e) {
    void e;
    return false;
  }
};

const fits = (text: string): boolean => new TextEncoder().encode(text).length <= CLOUD_MAX_BYTES;

export async function syncLib(ask: Port['ask'], uid: string, io: LibIo): Promise<LibPhase> {
  const state = (): LibCloud => {
    const s = io.read();
    if (!s || s.uid !== uid) throw new Refused();
    return s;
  };
  const call = async (m: Parameters<Port['ask']>[0]): Promise<unknown> => {
    const r = await ask(m);
    if (!r.ok) throw new Refused();
    return r.value;
  };
  const send = async (item: PushItem): Promise<boolean> => (await call({ do: 'keep', uid, item })) === 'ok';
  const later = (at: number | null): number => Math.max(io.now(), (at ?? 0) + 1);

  const round = async (): Promise<LibPhase | 'again'> => {
    const docs = await call({ do: 'mine', uid }) as MineDoc[];
    const lib = docs.find(d => d.id === 'lib');
    const img = docs.find(d => d.id === 'img');
    if (lib && !io.allowed()) io.agree();
    if (!io.allowed()) return 'ask';
    if (lib && lib.schema > SCHEMA) return 'newer';
    let phase: LibPhase = 'ok';

    if (lib && lib.updated !== state().at && readable(lib.data)) {
      await io.put({ t: 'cloudLib', base: state().base, theirs: lib.data });
      io.save({ ...state(), at: lib.updated, base: lib.data });
    }
    const text = cloudData(io.current());
    if (text !== state().base && (lib || !libEmpty(io.current()))) {
      if (!fits(text)) phase = 'big';
      else {
        const updated = later(lib?.updated ?? null);
        if (!(await send({ id: 'lib', updated, gone: false, data: text, base: lib?.updated ?? null }))) return 'again';
        io.save({ ...state(), at: updated, base: text });
      }
    }

    const { want } = state();
    if (want === false) {
      if (img && !img.gone && !(await send({ id: 'img', updated: later(img.updated), gone: true, data: '', base: img.updated }))) return 'again';
      io.save({ ...state(), img: false, want: state().want === false ? null : state().want, imgAt: null, imgBase: null });
      return phase;
    }
    if (want === null && (!img || img.gone)) {
      if (state().img) io.save({ ...state(), img: false, imgAt: null, imgBase: null });
      return phase;
    }
    if (img && !img.gone && img.updated !== state().imgAt) {
      const got = parse(img.data);
      const theirs = { sign: picture(got.sign), stamp: picture(got.stamp) };
      await io.put({ t: 'cloudImages', base: state().imgBase, theirs });
      io.save({ ...state(), img: true, imgAt: img.updated, imgBase: markImages(theirs) });
    }
    const { sign, stamp } = io.current().brand;
    const now = markImages({ sign, stamp });
    const old = state().imgBase;
    if (!img || img.gone || old?.sign !== now.sign || old.stamp !== now.stamp) {
      const data = JSON.stringify({ sign, stamp });
      if (!fits(data)) return 'big';
      const updated = later(img?.updated ?? null);
      if (!(await send({ id: 'img', updated, gone: false, data, base: img?.updated ?? null }))) return 'again';
      io.save({ ...state(), imgAt: updated, imgBase: now });
    }
    io.save({ ...state(), img: true, want: state().want === true ? null : state().want });
    return phase;
  };

  try {
    for (let i = 0; i < ROUNDS; i++) {
      const phase = await round();
      if (phase !== 'again') return phase;
    }
    return 'error';
  } catch (e) {
    void e;
    return 'error';
  }
}
