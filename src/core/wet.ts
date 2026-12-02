const WET_RX = /(?<![а-яё])(ванн|санузе?л|с\s*[/\\]\s*у(?![а-яё])|душ|бан[яиеюь](?![а-яё])|саун|парилк|бассейн|постирочн|прачечн)/i;

export function isWetRoom(name: string | undefined): boolean {
  return WET_RX.test((name ?? '').toLowerCase());
}
