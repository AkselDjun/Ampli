import { useEffect } from 'react';
import type { ComponentType } from 'react';
import { PANEL_READ_ENABLED, VOICE_ENABLED } from '../core/flags';
import { toast } from './toast';
import { PartGuard } from './PartGuard';

const all: (() => Promise<unknown>)[] = [];

export const PRINT_FAIL_TEXT = 'Не удалось подготовить документ к печати. Проверьте интернет и попробуйте ещё раз';
export const PART_FAIL_TEXT = 'Не удалось загрузить раздел. Проверьте интернет и откройте его ещё раз. Если приложение обновилось, перезагрузите страницу.';

function PartFailed({ onGone }: { onGone: () => void }) {
  useEffect(() => {
    toast(PART_FAIL_TEXT, { tone: 'bad', label: 'Перезагрузить', run: () => window.location.reload() });
    return onGone;
  }, [onGone]);
  return null;
}

const RELOAD_KEY = 'ampli-part-reload';
const RELOAD_GAP_MS = 60_000;

async function reloadIfOnline(error: unknown): Promise<boolean> {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) < RELOAD_GAP_MS) return false;
    const file = /https?:\S+\.js/.exec(error instanceof Error ? error.message : '')?.[0] ?? document.baseURI;
    await fetch(file, { cache: 'no-store' });
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch (e) {
    void e;
    return false;
  }
  window.location.reload();
  return true;
}

export function part<P extends object>(load: () => Promise<ComponentType<P>>, quiet?: string): ComponentType<P> & { preload: () => Promise<ComponentType<P>>; ready: () => boolean } {
  let C: ComponentType<P> | undefined;
  let wait: Promise<ComponentType<P>> | undefined;
  let pending: Promise<void> | undefined;
  let failed = false;
  let again = false;
  const preload = () => {
    if (!wait) {
      wait = load().then(x => (C = x));
      wait.catch(() => { wait = undefined; });
    }
    return wait;
  };
  const attempt = (): Promise<void> => {
    if (!pending) {
      pending = preload().then(
        () => { pending = undefined; },
        async (e: unknown) => {
          if (again && await reloadIfOnline(e)) return new Promise<void>(() => undefined);
          pending = undefined;
          failed = true;
          again = true;
          return undefined;
        }
      );
    }
    return pending;
  };
  const retry = () => { failed = false; };
  const reopened = (props: { open?: boolean }) => {
    if (C || !again || props.open !== false) return false;
    retry();
    return true;
  };
  function Body(props: P) {
    if (reopened(props)) return null;
    if (!C && failed) return <PartFailed onGone={retry} />;
    if (!C) throw attempt();
    const X = C;
    return <X {...props} />;
  }
  const Part = (props: P) => <PartGuard of={props as Record<string, unknown>} quiet={quiet}><Body {...props} /></PartGuard>;
  all.push(preload);
  return Object.assign(Part, { preload, ready: () => !!C });
}

export function preloadable<T>(load: () => Promise<T>): { get: () => T | undefined; load: () => Promise<T> } {
  let v: T | undefined;
  let w: Promise<T> | undefined;
  const pre = () => {
    if (!w) {
      w = load().then(x => (v = x));
      w.catch(() => { w = undefined; });
    }
    return w;
  };
  all.push(pre);
  return { get: () => v, load: pre };
}

export const preloadParts = (): Promise<unknown> => Promise.all(all.map(f => f()));

export const PartPlan = part(() => import('./part/PartPlan').then(m => m.PartPlan));
export const PartSteps = part(() => import('./part/StepsTab').then(m => m.StepsTab));
export const PartMap = part(() => import('./part/PartMap').then(m => m.PartMap));
export const MapCard = part(() => import('./part/MapCard').then(m => m.MapCard));
export const StepMap = part(() => import('./part/StepMap').then(m => m.StepMap));
export const PartReport = part(() => import('./part/PartReport').then(m => m.PartReport));
export const PartSay = part(() => import('./part/PartSay').then(m => m.PartSay));
export const Dictate = VOICE_ENABLED ? part(() => import('./part/Dictate').then(m => m.Dictate)) : null;
export const PanelRead = PANEL_READ_ENABLED ? part(() => import('./part/PanelRead').then(m => m.PanelRead)) : null;
export const PartHome = part(() => import('./part/PartHome').then(m => m.PartHome));
export const ObjectDrawer = part(() => import('../app/ObjectDrawer').then(m => m.ObjectDrawer));
export const ProblemSheet = part(() => import('./ProblemSheet').then(m => m.ProblemSheet));
export const RowPeek = part(() => import('./RowPeek').then(m => m.RowPeek));
export const StageBar = part(() => import('./StageBar').then(m => m.StageBar));
export const PanelPane = part(() => import('./Side').then(m => m.PanelPane));
export const Summary = part(() => import('./Side').then(m => m.Summary));
export const Editor = part(() => import('./Editor').then(m => m.Editor));
export const FlatView = part(() => import('./flat3d/FlatView').then(m => m.FlatView));
export const FlatList = part(() => import('./flat3d/FlatView').then(m => m.FlatList));
export const CabFlat = part(() => import('./flat3d/CabFlat').then(m => m.CabFlat));
export const FloorSheet = part(() => import('./FloorSheet').then(m => m.FloorSheet));
export const WeakSheet = part(() => import('./WeakSheet').then(m => m.WeakSheet));
export const NormSheet = part(() => import('./NormSheet').then(m => m.NormSheet));
export const QuoteSheet = part(() => import('./QuoteSheet').then(m => m.QuoteSheet));
export const OldCard = part(() => import('./OldWiring').then(m => m.OldCard));
export const CallSheet = part(() => import('./CallSheet').then(m => m.CallSheet));
export const GridSheet = part(() => import('./GridSheet').then(m => m.GridSheet));
export const ShopSheet = part(() => import('./ShopSheet').then(m => m.ShopSheet));
export const PanelSheet = part(() => import('./PanelSheet').then(m => m.PanelSheet));
export const WorkSheet = part(() => import('./WorkSheet').then(m => m.WorkSheet));
export const PrintDoc = part(() => import('./PrintDoc').then(m => m.PrintDoc), PRINT_FAIL_TEXT);
export const DrawingA3 = part(() => import('./DrawingA3').then(m => m.DrawingA3));
export const NetMark = part(() => import('./NetMark').then(m => m.NetMark));
export const FeedCard = part(() => import('./FeedCard').then(m => m.FeedCard));
export const NetCard = part(() => import('./NetCard').then(m => m.NetCard));
export const AutoBackupSheet = part(() => import('./AutoBackupSheet').then(m => m.AutoBackupSheet));
export const ProjectsSheet = part(() => import('./sheets').then(m => m.ProjectsSheet));
export const EstimateSheet = part(() => import('./EstimateSheet').then(m => m.EstimateSheet));
export const LibSheet = part(() => import('./LibSheet').then(m => m.LibSheet));
export const CompareSheet = part(() => import('./CompareSheet').then(m => m.CompareSheet));
export const PlanSheet = part(() => import('./PlanSheet').then(m => m.PlanSheet));
export const FloorPlan = part(() => import('./floorplan/FloorPlan').then(m => m.FloorPlan));
export const NewProjectSheet = part(() => import('./NewProject').then(m => m.NewProjectSheet));
export const RoomsSheet = part(() => import('./RoomsSheet').then(m => m.RoomsSheet));
export const EstimateView = part(() => import('./EstimateView').then(m => m.EstimateView));
export const OwnerView = part(() => import('./Passport').then(m => m.OwnerView));
export const Onboarding = part(() => import('./Onboarding').then(m => m.Onboarding));
export const TraceSheet = part(() => import('./Traces').then(m => m.TraceSheet));
export const Qr = part(() => import('./Qr').then(m => m.Qr));
export const SumBox = part(() => import('./Overview').then(m => m.SumBox));
export const ProjectStrip = part(() => import('./Cockpit').then(m => m.ProjectStrip));
export const TodoBox = part(() => import('./Cockpit').then(m => m.TodoBox));
export const TodoSheet = part(() => import('./Cockpit').then(m => m.TodoSheet));
export const HomeCard = part(() => import('./Cockpit').then(m => m.HomeCard));
export const LiveView = part(() => import('./LiveView').then(m => m.LiveView));
export const PassView = part(() => import('./PassView').then(m => m.PassView));
export const AskTab = part(() => import('./AskTab').then(m => m.AskTab));
export const AskView = part(() => import('./AskView').then(m => m.AskView));
export const PassBox = part(() => import('./PassBox').then(m => m.PassBox));
export const TeamSheet = part(() => import('./team/TeamSheet').then(m => m.TeamSheet));
export const JoinSheet = part(() => import('./team/JoinSheet').then(m => m.JoinSheet));
export const LiveLink = part(() => import('./LiveLink').then(m => m.LiveLink));
export const NudgeSheet = part(() => import('./NudgeSheet').then(m => m.NudgeSheet));
export const ApprovalSheet = part(() => import('./ApprovalSheet').then(m => m.ApprovalSheet));
