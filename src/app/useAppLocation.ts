import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../core/types';
import type { EstimateShare, LiveAddress, TeamAddress } from '../core/links';
import { isLockedLink, readLiveHash, readPassHash, readTeamHash, unpackApproval, unpackOrderReply } from '../core/links';
import { readAskHash } from '../core/asks';
import type { Approval, OrderReply } from '../core/deal';
import { NewerSchema } from '../core/migrate';
import { LINK_FAIL_TEXT, getCodec, loadCodec } from '../ui/linkCodec';
import { toastBad } from '../ui/toast';
import { useSheetStack } from './useSheetStack';
import { defaultTab, sheetTabs } from './deepLink';
import { clearLocation, readLocation, subscribeLocation, writeSheetLocation } from './location';
import type { AppLink, AppLocation } from './location';
import type { AppSheet, SheetId, SheetNav } from './types';

type Codec = NonNullable<ReturnType<typeof getCodec>>;

export const BROKEN_LINK_TEXT = 'Ссылка повреждена или обрезана, её не удалось открыть. Попросите отправить её ещё раз.';
export const NEWER_LINK_TEXT = 'Ссылка из более новой версии Ampli. Обновите страницу.';

export interface LockedLink {
  kind: 'project' | 'owner';
  data: string;
}

export type UnlockResult = 'ok' | 'wrong' | 'broken';

export interface ReplyText {
  text: string;
  signed?: boolean;
}

interface Opened {
  incoming: Project | null;
  owner: Project | null;
  shared: EstimateShare | null;
  locked: LockedLink | null;
  approval: Approval | null;
  orderReply: OrderReply | null;
  reply: ReplyText | null;
  live: LiveAddress | null;
  pass: LiveAddress | null;
  ask: LiveAddress | null;
  join: TeamAddress | null;
}

const NONE: Opened = { incoming: null, owner: null, shared: null, locked: null, approval: null, orderReply: null, reply: null, live: null, pass: null, ask: null, join: null };

const lockedOf = (link: AppLink | undefined): LockedLink | null => (link && (link.kind === 'project' || link.kind === 'owner') && isLockedLink(link.data) ? { kind: link.kind, data: link.data } : null);

const unpackRaw = (c: Codec, link: AppLink | undefined): Opened => {
  if (!link) return NONE;
  const locked = lockedOf(link);
  if (locked) return { ...NONE, locked };
  if (link.kind === 'live') return { ...NONE, live: readLiveHash(link.data) };
  if (link.kind === 'pass') return { ...NONE, pass: readPassHash(link.data) };
  if (link.kind === 'ask') return { ...NONE, ask: readAskHash(link.data) };
  if (link.kind === 'team') return { ...NONE, join: readTeamHash(link.data) };
  if (link.kind === 'approval') return { ...NONE, approval: unpackApproval(link.data), orderReply: unpackOrderReply(link.data), reply: { text: link.data } };
  if (link.kind === 'project') return { ...NONE, incoming: c.unpackProject(link.data) };
  if (link.kind === 'owner') return { ...NONE, owner: c.unpackProject(link.data) };
  return { ...NONE, shared: c.unpackEstimate(link.data) };
};

const unpackOr = (c: Codec, link: AppLink | undefined): Opened | 'newer' => {
  try {
    return unpackRaw(c, link);
  } catch (e) {
    if (e instanceof NewerSchema) return 'newer';
    throw e;
  }
};

const unpack = (c: Codec, link: AppLink | undefined): Opened => {
  const o = unpackOr(c, link);
  return o === 'newer' ? NONE : o;
};

const opened = (o: Opened): boolean => !!(o.incoming || o.owner || o.shared || o.locked || o.approval || o.orderReply || o.live || o.pass || o.ask || o.join);

const approvalOf = (link: AppLink | undefined): Approval | null => (link?.kind === 'approval' ? unpackApproval(link.data) : null);

const orderReplyOf = (link: AppLink | undefined): OrderReply | null => (link?.kind === 'approval' ? unpackOrderReply(link.data) : null);

const replyOf = (link: AppLink | undefined): ReplyText | null => (link?.kind === 'approval' ? { text: link.data } : null);

const liveOf = (link: AppLink | undefined): LiveAddress | null => (link?.kind === 'live' ? readLiveHash(link.data) : null);

const passOf = (link: AppLink | undefined): LiveAddress | null => (link?.kind === 'pass' ? readPassHash(link.data) : null);

const askOf = (link: AppLink | undefined): LiveAddress | null => (link?.kind === 'ask' ? readAskHash(link.data) : null);

const joinOf = (link: AppLink | undefined): TeamAddress | null => (link?.kind === 'team' ? readTeamHash(link.data) : null);

export interface AppLocationApi {
  sheet: SheetId;
  nav: SheetNav;
  setSheet: (sheet: SheetId) => void;
  pushSheet: (sheet: AppSheet) => void;
  openSheet: (sheet: AppSheet, tab?: string) => void;
  tabOf: (sheet: AppSheet) => string | undefined;
  setTab: (sheet: AppSheet, tab: string) => void;
  resetTabs: (keep: SheetId) => void;
  incoming: Project | null;
  owner: Project | null;
  shared: EstimateShare | null;
  locked: LockedLink | null;
  unlock: (password: string) => Promise<UnlockResult>;
  dropLocked: () => void;
  dropIncoming: () => void;
  closeShared: () => void;
  ownerToIncoming: () => void;
  approval: Approval | null;
  orderReply: OrderReply | null;
  reply: ReplyText | null;
  dropApproval: () => void;
  live: LiveAddress | null;
  closeLive: () => void;
  pass: LiveAddress | null;
  closePass: (project?: Project) => void;
  ask: LiveAddress | null;
  closeAsk: () => void;
  join: TeamAddress | null;
  closeJoin: () => void;
  openReply: (text: string, signed: boolean) => boolean;
}

export function useAppLocation({ bootSheet }: { bootSheet: boolean }): AppLocationApi {
  const { sheet, setSheet, pushSheet, nav: stackNav } = useSheetStack();
  const [shown, setShown] = useState<SheetId>(null);
  const [shownOf, setShownOf] = useState<SheetId>(sheet);
  if (shownOf !== sheet) {
    setShownOf(sheet);
    setShown(null);
  }
  const markShown = useCallback(() => setShown(sheet), [sheet]);
  const nav = useMemo(() => ({ ...stackNav, shown: markShown }), [stackNav, markShown]);
  const [tabs, setTabs] = useState<Partial<Record<AppSheet, string>>>({});
  const [links, setLinks] = useState<Opened>(() => {
    const c = getCodec();
    const link = readLocation().link;
    return c ? unpack(c, link) : { ...NONE, locked: lockedOf(link), approval: approvalOf(link), orderReply: orderReplyOf(link), reply: replyOf(link), live: liveOf(link), pass: passOf(link), ask: askOf(link), join: joinOf(link) };
  });

  const openSheet = useCallback((id: AppSheet, tab?: string) => {
    if (tab && sheetTabs(id).includes(tab)) setTabs(t => (t[id] === tab ? t : { ...t, [id]: tab }));
    setSheet(id);
  }, [setSheet]);
  const setTab = useCallback((id: AppSheet, tab: string) => {
    setTabs(t => (t[id] === tab ? t : { ...t, [id]: tab }));
  }, []);
  const resetTabs = useCallback((keep: SheetId) => {
    setTabs(t => {
      const kept = keep ? t[keep] : undefined;
      return kept ? { [keep as AppSheet]: kept } : {};
    });
  }, []);
  const tabOf = useCallback((id: AppSheet) => tabs[id] ?? defaultTab(id), [tabs]);
  const sheetTab = sheet ? tabs[sheet] ?? defaultTab(sheet) : undefined;

  const visible = sheet !== null && shown === sheet ? sheet : null;
  useEffect(() => {
    writeSheetLocation(visible, sheetTab);
  }, [visible, sheetTab]);

  const bootLoc = useRef<AppLocation | null>(bootSheet ? readLocation() : null);
  useEffect(() => {
    let live = true;
    const applyLink = (c: Codec, loc: AppLocation, full: boolean) => {
      const got = unpackOr(c, loc.link);
      const next = got === 'newer' ? NONE : got;
      if (full) setLinks(prev => ({ incoming: loc.link?.kind === 'project' ? next.incoming : prev.incoming, owner: next.owner, shared: next.shared, locked: next.locked && prev.locked?.data === next.locked.data ? prev.locked : next.locked, approval: next.approval, orderReply: next.orderReply, reply: next.reply, live: next.live, pass: next.pass, ask: next.ask, join: next.join }));
      if (!loc.link || opened(next)) return;
      toastBad(got === 'newer' ? NEWER_LINK_TEXT : BROKEN_LINK_TEXT);
      clearLocation();
    };
    const handle = (loc: AppLocation, full: boolean) => {
      if (loc.link?.kind === 'approval') {
        const approval = approvalOf(loc.link);
        const orderReply = orderReplyOf(loc.link);
        if (approval || orderReply) {
          if (full) setLinks(prev => ({ ...NONE, incoming: prev.incoming, approval, orderReply, reply: replyOf(loc.link) }));
          return;
        }
        toastBad(BROKEN_LINK_TEXT);
        clearLocation();
        return;
      }
      if (loc.link?.kind === 'live' || loc.link?.kind === 'pass' || loc.link?.kind === 'ask' || loc.link?.kind === 'team') {
        const at = { live: liveOf(loc.link), pass: passOf(loc.link), ask: askOf(loc.link), join: joinOf(loc.link) };
        if (!(at.live ?? at.pass ?? at.ask ?? at.join)) {
          toastBad(BROKEN_LINK_TEXT);
          clearLocation();
          return;
        }
        if (full) setLinks(prev => ({ ...NONE, incoming: prev.incoming, ...at }));
        return;
      }
      const c = getCodec();
      if (c) {
        applyLink(c, loc, full);
        return;
      }
      if (loc.link) {
        void loadCodec().then(m => { if (live) applyLink(m, loc, true); }, () => { if (live) toastBad(LINK_FAIL_TEXT); });
        return;
      }
      if (full) setLinks(prev => ({ ...NONE, incoming: prev.incoming, locked: lockedOf(loc.link) }));
    };
    const boot = bootLoc.current;
    const t = window.setTimeout(() => { if (boot?.sheet) openSheet(boot.sheet, boot.tab); }, 0);
    handle(readLocation(), false);
    const off = subscribeLocation(loc => {
      if (loc.sheet) openSheet(loc.sheet, loc.tab);
      handle(loc, true);
    });
    return () => {
      live = false;
      window.clearTimeout(t);
      off();
    };
  }, [openSheet]);

  const dropIncoming = useCallback(() => {
    setLinks(prev => ({ ...prev, incoming: null }));
    clearLocation();
  }, []);
  const closeShared = useCallback(() => {
    clearLocation();
    setLinks(prev => ({ ...prev, shared: null }));
  }, []);
  const ownerToIncoming = useCallback(() => {
    clearLocation();
    setLinks(prev => ({ ...NONE, incoming: prev.owner }));
  }, []);
  const locked = links.locked;
  const unlock = useCallback(async (password: string): Promise<UnlockResult> => {
    if (!locked) return 'broken';
    let p: Project | null;
    let newer = false;
    try {
      const c = await loadCodec();
      p = await c.unlockProject(locked.data, password);
    } catch (e) {
      if (e instanceof Error && e.message === 'wrong password') return 'wrong';
      p = null;
      if (e instanceof NewerSchema) newer = true;
    }
    if (!p) {
      setLinks(prev => ({ ...prev, locked: null }));
      clearLocation();
      toastBad(newer ? NEWER_LINK_TEXT : BROKEN_LINK_TEXT);
      return 'broken';
    }
    const found = p;
    setLinks(prev => (locked.kind === 'owner' ? { ...prev, owner: found, locked: null } : { ...prev, incoming: found, locked: null }));
    return 'ok';
  }, [locked]);
  const dropApproval = useCallback(() => {
    setLinks(prev => ({ ...prev, approval: null, orderReply: null, reply: null }));
    if (readLocation().link?.kind === 'approval') clearLocation();
  }, []);
  const closeLive = useCallback(() => {
    clearLocation();
    setLinks(prev => ({ ...prev, live: null }));
  }, []);
  const closePass = useCallback((project?: Project) => {
    clearLocation();
    setLinks(prev => ({ ...prev, pass: null, incoming: project ?? prev.incoming }));
  }, []);
  const closeAsk = useCallback(() => {
    clearLocation();
    setLinks(prev => ({ ...prev, ask: null }));
  }, []);
  const closeJoin = useCallback(() => {
    clearLocation();
    setLinks(prev => ({ ...prev, join: null }));
  }, []);
  const openReply = useCallback((text: string, signed: boolean): boolean => {
    const approval = unpackApproval(text);
    const orderReply = unpackOrderReply(text);
    if (!approval && !orderReply) return false;
    setLinks(prev => ({ ...prev, approval, orderReply, reply: { text, signed } }));
    return true;
  }, []);
  const dropLocked = useCallback(() => {
    setLinks(prev => ({ ...prev, locked: null }));
    clearLocation();
  }, []);

  return { sheet, nav, setSheet, pushSheet, openSheet, tabOf, setTab, resetTabs, ...links, unlock, dropLocked, dropIncoming, closeShared, ownerToIncoming, dropApproval, closeLive, closePass, closeAsk, closeJoin, openReply };
}
