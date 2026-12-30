import { PANEL_READ_ENABLED, VOICE_ENABLED } from '../../core/flags';
import { part } from '../parts';

export const Dictate = VOICE_ENABLED ? part(() => import('./Dictate').then(m => m.Dictate)) : null;
export const PanelRead = PANEL_READ_ENABLED ? part(() => import('./PanelRead').then(m => m.PanelRead)) : null;
