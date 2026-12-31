const COPY = /^ampli-premigrate-(\d+)$/;
const versionOf = (key: string): number => Number(COPY.exec(key)?.[1]);

export function dropCopies(keep = ''): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
    keys.filter(k => COPY.test(k) && k !== keep).forEach(k => localStorage.removeItem(k));
  } catch (e) {
    void e;
  }
}

export function newestCopy(): string {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '').filter(k => COPY.test(k));
  return keys.sort((a, b) => versionOf(b) - versionOf(a))[0] ?? '';
}

export function putLocal(key: string, text: string): boolean {
  for (const again of [false, true]) {
    try {
      if (again) dropCopies(key);
      localStorage.setItem(key, text);
      return true;
    } catch (e) {
      void e;
    }
  }
  return false;
}
