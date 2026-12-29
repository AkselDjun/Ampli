import reg64 from '../styles/ampli-pdf-400.ttf?inline';
import bold64 from '../styles/ampli-pdf-700.ttf?inline';
import { readFace } from '../core/pdf';

export const bytesOf = (url: string): Uint8Array => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));

export const regFile = bytesOf(reg64);
export const boldFile = bytesOf(bold64);
export const reg = readFace(regFile);
export const bold = readFace(boldFile);
