export function tell(to: Window | null | undefined, message: object): void {
  to?.postMessage(message, window.location.origin);
}
