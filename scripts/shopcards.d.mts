export interface Card {
  name: string;
  price: number;
  path: string;
}

export interface CardRule {
  card: RegExp;
  name: RegExp;
  price: RegExp;
  url: RegExp;
  per?: RegExp;
}

export interface Source {
  id: string;
  base: string;
  page: (path: string, n: number) => string;
  paths: string[];
  rule: CardRule;
}

export const SOURCES: Source[];
export function plain(s: string): string;
export function money(s: string): number;
export function readCards(html: string, rule: CardRule, base: string): Card[];
export function readRobots(text: string): (path: string) => boolean;
