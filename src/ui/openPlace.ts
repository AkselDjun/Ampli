import type { Project } from '../core/types';
import type { PartPlace, Place } from '../core/notices';
import type { MeasFocus } from './PanelSheet';
import type { AppSheet } from '../app/types';
import { APP_SHEET } from '../app/types';
import { aim } from './aim';

export interface PlaceActs {
  project: (id: string) => void;
  sheet: (id: AppSheet, tab?: string) => void;
  groups: () => void;
  group: (id: string) => void;
  net: () => void;
  old: () => void;
  meas: (line?: string, focus?: MeasFocus['id']) => void;
  date: (project: string) => void;
  part: (tab: PartPlace, line?: string) => void;
}

const same = (a: string | undefined, b: string): boolean => (a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

const inPage = (q: string): string => '.sheet[data-kind=page]:not([hidden]) ' + q;

export function openPlace(p: Project, at: Place, act: PlaceActs): void {
  if (at.k !== 'date') act.project(p.id);
  switch (at.k) {
    case 'group': return act.group(at.id);
    case 'net': return act.net();
    case 'old': return act.old();
    case 'changes':
      act.sheet(APP_SHEET.ESTIMATE);
      return aim([inPage('#chg-h')]);
    case 'link':
      act.sheet(APP_SHEET.ESTIMATE);
      return aim([inPage('.live-l'), inPage('.rep-client')]);
    case 'shop': return act.sheet(APP_SHEET.SHOP, 'buy');
    case 'walk': return act.sheet(APP_SHEET.WORK, 'walk');
    case 'build': return act.sheet(APP_SHEET.PANEL, 'assembly');
    case 'check':
      act.sheet(APP_SHEET.WORK, 'check');
      return aim([inPage('[data-check=' + CSS.escape(at.id) + ']')]);
    case 'docs':
      act.sheet(APP_SHEET.WORK, 'docs');
      return at.at ? aim([inPage(at.at === 'dates' ? '#aStart' : '#wk-signs')]) : undefined;
    case 'meas': return act.meas(at.id, at.focus);
    case 'room': {
      if (p.part) {
        act.part('work');
        return aim(['.pw-room[data-zone="' + CSS.escape(p.part.rooms.find(r => same(r.name, at.zone))?.name ?? at.zone) + '"]']);
      }
      act.groups();
      const first = p.lines.find(l => same(l.zone, at.zone));
      return aim(['.zone-h[data-zone="' + CSS.escape(first?.zone?.trim() ?? at.zone) + '"]'], first && (() => act.group(first.id)));
    }
    case 'date':
      act.date(p.id);
      return aim(['.dt-box [data-visit="' + CSS.escape(at.id) + '"]']);
    case 'part':
      act.part(at.tab, at.line);
      return at.zone ? aim(['.pw-room[data-zone="' + CSS.escape(at.zone) + '"]']) : undefined;
  }
}
