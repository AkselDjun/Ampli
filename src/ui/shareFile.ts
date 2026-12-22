const asFile = (name: string, text: string): File => new File([text], name, { type: 'text/plain' });

export function canShareFile(name: string, text: string): boolean {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [asFile(name, text)] });
  } catch (e) {
    void e;
    return false;
  }
}

export async function shareFile(title: string, name: string, text: string): Promise<'sent' | 'cancel'> {
  try {
    await navigator.share({ title, files: [asFile(name, text)] });
    return 'sent';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancel';
    throw e;
  }
}
