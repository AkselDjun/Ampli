import { APP_VERSION } from '../core/version';

export const SEEN_KEY = 'ampli-version';
const REPO_URL = 'https://github.com/AkselDjun/Ampli';
export const CHANGELOG_URL = REPO_URL + '/blob/main/CHANGELOG.md';

export const WHATS_NEW: Record<string, string> = {
  '0.4.0': 'новый вид, замок на устройстве, файлы и ссылки по паролю, лист сборки щитка'
};

export const updateNote = (version: string): string => 'Ampli обновлён до версии ' + version + (WHATS_NEW[version] ? '. Новое: ' + WHATS_NEW[version] : '');

export function updatedFrom(): string | null {
  try {
    const prev = localStorage.getItem(SEEN_KEY);
    localStorage.setItem(SEEN_KEY, APP_VERSION);
    return prev && prev !== APP_VERSION ? prev : null;
  } catch (e) {
    void e;
    return null;
  }
}
export const SUPPORT_URL = REPO_URL + '/issues/new';
