const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let uid = 1;
export const nid = (): string => 'i' + RUN + '-' + (uid++).toString(36);
export const pid = (): string => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function keepId(id: unknown): string {
  return typeof id === 'string' && id ? id : nid();
}
