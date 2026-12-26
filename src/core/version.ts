import { SN_CH2_AT, SN_CH2_DATE } from './norms';
declare const __APP_VERSION__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export const normsMain = (at: number = Date.now()): string => 'ТКП 339-2022 с изм. № 1, СН 4.04.01-2019 ' + (at >= SN_CH2_AT ? 'с изм. № 1 и № 2' : 'с изм. № 1 (изм. № 2 с ' + SN_CH2_DATE + ')');
export const normsEdition = (at?: number): string => normsMain(at) + ', ПУЭ табл. 1.3.4 и 1.3.6';
export const NORMS_EDITION = normsEdition();
export const NORMS_CHECKED = '05.11.2026';

export const stamp = (date: string, at?: number): string => 'Ampli ' + APP_VERSION + ' · нормы: ' + normsEdition(at) + ', сверено ' + NORMS_CHECKED + ' · ' + date;
