export interface Merge {
  no: string;
  branch: string;
  title: string;
}

export const HEAD: string;
export const UNRELEASED: string;
export function parseMerges(log: string): Merge[];
export function isDependency(merge: Merge): boolean;
export function releaseLines(merges: Merge[], unreleased?: string[]): string[];
export function splitUnreleased(changelog: string): { lines: string[]; rest: string };
export function addRelease(changelog: string, version: string, date: string, lines: string[]): string;
