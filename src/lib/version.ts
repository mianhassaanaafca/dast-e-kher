/** True when the published build number is higher than this app's. Anything unreadable counts as no update. */
export function isNewer(mine: number, published: string): boolean {
  const text = published.trim();
  return mine > 0 && /^\d{1,9}$/.test(text) && Number(text) > mine;
}
