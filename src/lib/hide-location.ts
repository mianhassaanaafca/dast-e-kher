/** Phones write where a video was filmed into the file, as text like +33.7215+073.0563/. This blanks it in place. */
export function hideLocation(bytes: Uint8Array): number {
  const PLUS = 43, MINUS = 45, DOT = 46, SLASH = 47;
  const digit = (b: number) => b >= 48 && b <= 57;
  let found = 0;
  for (let i = 0; i < bytes.length - 12; i++) {
    if (bytes[i] !== PLUS && bytes[i] !== MINUS) continue;
    if (!digit(bytes[i + 1]) || !digit(bytes[i + 2]) || bytes[i + 3] !== DOT) continue;
    let end = i + 4;
    while (end < i + 50 && (digit(bytes[end]) || [PLUS, MINUS, DOT].includes(bytes[end]))) end++;
    const text = String.fromCharCode(...bytes.subarray(i, end));
    if (bytes[end] !== SLASH || !/^[+-]\d\d\.\d+[+-]\d{3}\.\d+([+-][\d.]+)?$/.test(text)) continue;
    for (let j = i; j < end; j++) if (digit(bytes[j])) bytes[j] = 48;
    found++;
    i = end;
  }
  return found;
}
