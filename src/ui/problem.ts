import { localDay } from '../core/acts';
import { problemReport } from '../core/problem';
import type { ProblemEnv } from '../core/problem';
import { APP_VERSION, normsEdition } from '../core/version';
import { shareFile } from './shareFile';
import { readErrors } from '../store/errlog';

const mb = (bytes: number): string => (bytes / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' МБ';

async function storageInfo(): Promise<string> {
  try {
    const s = navigator.storage;
    if (!s) return 'нет данных';
    const kept = typeof s.persisted === 'function' ? await s.persisted() : false;
    const est = typeof s.estimate === 'function' ? await s.estimate() : null;
    const used = est && typeof est.usage === 'number' ? ', занято ' + mb(est.usage) : '';
    return (kept ? 'сохраняется постоянно' : 'браузер может очистить') + used;
  } catch (e) {
    void e;
    return 'нет данных';
  }
}

export async function problemEnv(): Promise<ProblemEnv> {
  return {
    app: APP_VERSION,
    norms: normsEdition(),
    agent: navigator.userAgent,
    lang: navigator.language,
    screen: window.innerWidth + '×' + window.innerHeight + ', ×' + Math.round(window.devicePixelRatio * 100) / 100,
    online: navigator.onLine,
    storage: await storageInfo(),
  };
}

export const problemName = (now: number): string => 'ampli-problem-' + localDay(now) + '.txt';

export async function problemFile(note: string, now = Date.now()): Promise<{ name: string; text: string }> {
  return { name: problemName(now), text: problemReport(readErrors(), await problemEnv(), now, note) };
}

export const shareProblem = (name: string, text: string): Promise<'sent' | 'cancel'> => shareFile('Отчёт о проблеме Ampli', name, text);
