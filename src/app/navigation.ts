import { APP_SHEET } from './types';
import type { AppSheet, SheetNav } from './types';
import { TASK_PLACE, TOUR_SCENE } from '../features/onboarding/model';
import type { TaskPlace, TourScene } from '../features/onboarding/model';

export const SHEET_TITLE: Readonly<Record<AppSheet, string>> = {
  [APP_SHEET.NETWORK]: 'Параметры сети',
  [APP_SHEET.PROJECTS]: 'Проекты',
  [APP_SHEET.ESTIMATE]: 'Смета',
  [APP_SHEET.PANEL]: 'Щиток',
  [APP_SHEET.WORK]: 'Приёмка',
  [APP_SHEET.LIBRARY]: 'Мои данные',
  [APP_SHEET.COMPARE]: 'Сравнение',
  [APP_SHEET.ROOMS]: 'Комнаты',
  [APP_SHEET.SHOP]: 'Где купить',
  [APP_SHEET.OLD_WIRING]: 'Старая проводка',
  [APP_SHEET.FLOOR]: 'Тёплый пол',
  [APP_SHEET.WEAK]: 'Слаботочка',
  [APP_SHEET.PLAN]: 'Черновик по фото или описанию',
  [APP_SHEET.NEW_PROJECT]: 'Новый проект',
  [APP_SHEET.QUOTE]: 'Прикинуть цену',
  [APP_SHEET.NORMS]: 'Вопрос по нормам',
  [APP_SHEET.CALL]: 'Поиск неисправности',
  [APP_SHEET.GRID]: 'Подключение к сети',
  [APP_SHEET.FLOOR_PLAN]: 'План',
  [APP_SHEET.TEAM]: 'Бригада'
};

const TOUR_SHEET: Partial<Record<TourScene, AppSheet>> = {
  [TOUR_SCENE.PANEL]: APP_SHEET.PANEL,
  [TOUR_SCENE.WORK]: APP_SHEET.WORK,
  [TOUR_SCENE.ESTIMATE]: APP_SHEET.ESTIMATE
};

export const sheetForTourScene = (scene: TourScene): AppSheet | null => TOUR_SHEET[scene] ?? null;

const TASK_SHEET: Partial<Record<TaskPlace, readonly [AppSheet, string?]>> = {
  [TASK_PLACE.PANEL]: [APP_SHEET.PANEL, 'board'],
  [TASK_PLACE.BUILD]: [APP_SHEET.PANEL, 'assembly'],
  [TASK_PLACE.MEAS]: [APP_SHEET.PANEL, 'meas'],
  [TASK_PLACE.ESTIMATE]: [APP_SHEET.ESTIMATE],
  [TASK_PLACE.CHECK]: [APP_SHEET.WORK, 'check'],
  [TASK_PLACE.DOCS]: [APP_SHEET.WORK, 'docs'],
  [TASK_PLACE.LIBRARY]: [APP_SHEET.LIBRARY],
  [TASK_PLACE.PLAN]: [APP_SHEET.FLOOR_PLAN]
};

export const sheetForTask = (at: TaskPlace): readonly [AppSheet, string?] | null => TASK_SHEET[at] ?? null;

export const parentSheetNav = (stack: readonly AppSheet[], pop: () => void): SheetNav => ({
  back: stack.length > 1 ? pop : undefined,
  to: stack.length > 1 ? SHEET_TITLE[stack[stack.length - 2]] : undefined
});
