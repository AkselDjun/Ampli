const files = new Map<string, File>();

export const keepFresh = (img: string, file: File): void => { files.set(img, file); };

export const isFresh = (img: string | undefined): boolean => !!img && files.has(img);

export function takeFresh(img: string | undefined): File | undefined {
  const file = img ? files.get(img) : undefined;
  if (img) files.delete(img);
  return file;
}
