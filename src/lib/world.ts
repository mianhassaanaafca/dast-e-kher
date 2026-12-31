import { Platform } from 'react-native';
import type { Lang } from './i18n';
import { nearestTehsil, toPlace } from './places';
import type { Place } from './types';

// Places outside Pakistan come from OpenStreetMap's free place search. Its rules: ask only when the person
// asks (never while typing), say which app is asking, and show the credit.
const SERVICE = 'https://nominatim.openstreetmap.org';
const HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'Dast-e-kher/1.0 (+https://dastekher.vercel.app)' };

type Answer = { name?: string; lat: string; lon: string; address?: Record<string, string> };
/** `country` is a two-letter code in small letters, such as "pk". */
export type Spot = { name: string; country: string; lat: number; lng: number };

const round = (n: number) => Math.round(n * 100) / 100; // about 1 km
const label = (parts: (string | undefined)[], lang: Lang) => [...new Set(parts.filter(Boolean))].join(lang === 'ur' ? '، ' : ', ').slice(0, 80);

async function ask(path: string, lang: Lang): Promise<any> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const answer = await fetch(`${SERVICE}/${path}&format=jsonv2&addressdetails=1&accept-language=${lang === 'ur' ? 'ur,en' : 'en'}`, { headers: HEADERS, signal: stop.signal });
    if (!answer.ok) throw new Error('place_search');
    return await answer.json();
  } catch {
    throw new Error('place_search');
  } finally {
    clearTimeout(timer);
  }
}

function toSpot(a: Answer, lang: Lang): Spot {
  const at = a.address ?? {};
  const town = a.name || at.city || at.town || at.village || at.county;
  return { name: label([town, at.state, at.country], lang), country: at.country_code ?? '', lat: round(Number(a.lat)), lng: round(Number(a.lon)) };
}

/** Cities, towns and villages anywhere in the world with this name. */
export async function searchWorld(typed: string, lang: Lang): Promise<Spot[]> {
  const found = (await ask(`search?q=${encodeURIComponent(typed.trim())}&featureType=settlement&limit=10`, lang)) as Answer[];
  const spots = new Map<string, Spot>();
  for (const spot of found.map((a) => toSpot(a, lang))) if (spot.name && !spots.has(spot.name)) spots.set(spot.name, spot); // a town can be listed twice
  return [...spots.values()];
}

/** The town at a position. Only the rough position is sent. Null in the open sea. */
export async function nameSpot(lat: number, lng: number, lang: Lang): Promise<Spot | null> {
  const a = await ask(`reverse?lat=${round(lat)}&lon=${round(lng)}&zoom=12`, lang);
  return a?.address ? { ...toSpot(a, lang), lat: round(lat), lng: round(lng) } : null;
}

/** In Pakistan a place also gets its district and tehsil, which lists there go by. Elsewhere lists go by distance. */
export function toWorldPlace({ name, country, lat, lng }: Spot, lang: Lang): Place {
  const near = country === 'pk' ? nearestTehsil(lat, lng) : null;
  return near ? { ...toPlace(near.district, near.tehsil, lang), lat, lng } : { area: name, lat, lng };
}
