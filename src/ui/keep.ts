export function kept(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch (e) {
    void e;
    return '';
  }
}

export function keep(key: string, v: string): void {
  try {
    localStorage.setItem(key, v);
  } catch (e) {
    void e;
  }
}
