/** Turns a typed day, month and year into YYYY-MM-DD, or null when there is no such date. Urdu digits are fine. */
export function parseBirth(day: string, month: string, year: string): string | null {
  const [d, m, y] = [day, month, year].map((s) => Number(s.trim().replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))));
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!(y > 1900) || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** 18 or older on the given day. */
export function isAdult(born: string, today = new Date()): boolean {
  const limit = new Date(Date.UTC(today.getFullYear() - 18, today.getMonth(), today.getDate()));
  return born <= limit.toISOString().slice(0, 10);
}
