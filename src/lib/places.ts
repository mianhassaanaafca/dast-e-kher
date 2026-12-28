import type { Lang } from './i18n';
import data from './places.json';
import type { Place } from './types';

// Every district and tehsil of Pakistan, from the 2023 census lists. A tehsil whose own position is not
// known has its district's position, so lists go by name first and by distance second.
type Tehsil = [en: string, ur: string, lat: number, lng: number];
export type District = { en: string; ur: string; tehsils: Tehsil[] };
export type Province = { en: string; ur: string; districts: District[] };
export const PROVINCES = data as unknown as Province[];

const districts = new Map(PROVINCES.flatMap((p) => p.districts.map((d) => [d.en, { ...d, province: p }] as const)));
const pick = (en: string, ur: string, lang: Lang) => (lang === 'ur' && ur ? ur : en);
const comma = (lang: Lang) => (lang === 'ur' ? '، ' : ', ');

export const findDistrict = (en?: string | null) => (en ? districts.get(en) : undefined);
export const placeName = (x: { en: string; ur: string }, lang: Lang) => pick(x.en, x.ur, lang);
export const districtName = (en: string, lang: Lang) => pick(en, districts.get(en)?.ur ?? '', lang);
export const tehsilName = (district: string, en: string, lang: Lang) => pick(en, districts.get(district)?.tehsils.find((t) => t[0] === en)?.[1] ?? '', lang);

/** "Daska, Sialkot", or just "Sialkot" when both have the same name. */
export function fullName(district: string, tehsil: string, lang: Lang): string {
  return [...new Set([tehsilName(district, tehsil, lang), districtName(district, lang)])].join(comma(lang));
}

export function toPlace(district: string, tehsil: string, lang: Lang): Place {
  const [, , lat, lng] = districts.get(district)!.tehsils.find((t) => t[0] === tehsil)!;
  return { area: fullName(district, tehsil, lang), lat, lng, district, tehsil };
}

/** Tehsils whose own name, or district's name, contains what was typed. Names that start with it come first. */
export function searchPlaces(typed: string, limit = 12): { district: string; tehsil: string }[] {
  const q = typed.trim().toLowerCase();
  const found: { district: string; tehsil: string; rank: number }[] = [];
  for (const [district, d] of districts) {
    for (const [en, ur] of d.tehsils) {
      const own = [en.toLowerCase(), ur];
      const rank = own.some((n) => n.startsWith(q)) ? 0 : own.some((n) => n.includes(q)) ? 1 : [district.toLowerCase(), d.ur].some((n) => n.startsWith(q)) ? 2 : 3;
      if (rank < 3) found.push({ district, tehsil: en, rank });
    }
  }
  return found.sort((a, b) => a.rank - b.rank || a.tehsil.localeCompare(b.tehsil)).slice(0, limit);
}

/** The closest tehsil centre. Near a border it can be the neighbour, so people are asked to check it. */
export function nearestTehsil(lat: number, lng: number): { district: string; tehsil: string } | null {
  let best: { district: string; tehsil: string } | null = null;
  let least = 1; // about 100 km: further than that is outside Pakistan
  for (const [district, d] of districts) {
    for (const [tehsil, , a, b] of d.tehsils) {
      const far = Math.hypot(a - lat, (b - lng) * Math.cos((lat * Math.PI) / 180));
      if (far < least) {
        least = far;
        best = { district, tehsil };
      }
    }
  }
  return best;
}
