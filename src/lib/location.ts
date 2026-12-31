import * as Location from 'expo-location';
import { Platform } from 'react-native';
import type { Lang } from './i18n';
import { nearestTehsil, toPlace } from './places';
import type { Place } from './types';
import { nameSpot, toWorldPlace, type Spot as Named } from './world';

const round = (n: number) => Math.round(n * 100) / 100; // about 1 km

type Spot = { latitude: number; longitude: number };
const MINUTE = 60_000;

/** Fails when the work fails or takes too long. */
function within<R>(ms: number, work: Promise<R>): Promise<R> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('location')), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** The first try that gives a position. A refusal ends it at once, because trying again cannot help. */
async function firstOf(tries: (() => Promise<Spot | null>)[]): Promise<Spot> {
  for (const attempt of tries) {
    const spot = await attempt().catch((e: unknown) => {
      if (e instanceof Error && e.message === 'location_denied') throw e;
      return null;
    });
    if (spot) return spot;
  }
  throw new Error('location');
}

/** Browsers and the Windows and Mac app. The browser's own time limit starts only after the person has answered its question. */
async function locateOnWeb(exact: boolean): Promise<Spot> {
  if (!navigator.geolocation) throw new Error('location');
  const state = await navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state, () => 'prompt');
  if (state === 'denied') throw new Error('location_denied');
  const ask = (enableHighAccuracy: boolean, timeout: number, maximumAge: number) => () => new Promise<Spot>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (found) => resolve(found.coords),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'location_denied' : 'location')),
      { enableHighAccuracy, timeout, maximumAge },
    ));
  // The outer limit is for computers that never answer at all.
  return within(state === 'granted' ? 45_000 : 3 * MINUTE, firstOf(exact ? [ask(true, 25_000, 0)] : [ask(false, 12_000, 10 * MINUTE), ask(true, 25_000, 10 * MINUTE), ask(false, 3_000, 24 * 60 * MINUTE)]));
}

/** Phones. The questions to the person have no time limit; only the search has. */
async function locateOnPhone(exact: boolean): Promise<Spot> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('location_denied');
  if (Platform.OS === 'android') await Location.enableNetworkProviderAsync().catch(() => {}); // offers to turn location on
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('location_off');
  const now = (accuracy: Location.Accuracy, ms: number) => () =>
    within(ms, Location.getCurrentPositionAsync({ accuracy, mayShowUserSettingsDialog: false })).then((p) => p.coords);
  const recent = (maxAge: number, requiredAccuracy: number) => () =>
    within(5_000, Location.getLastKnownPositionAsync({ maxAge, requiredAccuracy })).then((p) => p?.coords ?? null);
  const { Balanced, High } = Location.Accuracy;
  return firstOf(exact
    ? [now(High, 25_000), recent(2 * MINUTE, 150)]
    : [recent(10 * MINUTE, 3_000), now(Balanced, 12_000), now(High, 25_000), recent(24 * 60 * MINUTE, 10_000)]);
}

const locate = (exact: boolean) => (Platform.OS === 'web' ? locateOnWeb(exact) : locateOnPhone(exact));

/** The exact position, for sending in a chat. Call it only after the person has agreed. */
export async function exactPosition(): Promise<{ lat: number; lng: number }> {
  try {
    const { latitude, longitude } = await locate(true);
    return { lat: latitude, lng: longitude };
  } catch {
    throw new Error('position');
  }
}

/** The closest tehsil, with a rough position. Null far from Pakistan. Just across the border it guesses wrong; placeAt puts that right. */
export function tehsilAt(latitude: number, longitude: number, lang: Lang): Place | null {
  const lat = round(latitude);
  const lng = round(longitude);
  const near = nearestTehsil(lat, lng);
  return near && { ...toPlace(near.district, near.tehsil, lang), lat, lng };
}

/** The place at a position anywhere in the world. When nothing says which country it is, it goes by the closest tehsil, and far from any the person types the area. */
export async function placeAt(latitude: number, longitude: number, lang: Lang): Promise<Place> {
  const [lat, lng] = [round(latitude), round(longitude)];
  const phone = await nameOnPhone(lat, lng);
  const named = phone ?? await nameSpot(lat, lng, lang).catch(() => null);
  if (named?.country && named.country !== 'pk') return toWorldPlace(named, lang);
  const place = tehsilAt(lat, lng, lang);
  if (place) return { ...place, area: phone?.town || place.area };
  return { area: named?.name ?? '', lat, lng };
}

/** Asks for permission, then returns a rough position and its place. The exact position never leaves this function. */
export async function findMe(lang: Lang): Promise<Place> {
  const { latitude, longitude } = await locate(false);
  return placeAt(latitude, longitude, lang);
}

/** The phone's own address service, when it has one. */
async function nameOnPhone(lat: number, lng: number): Promise<(Named & { town: string }) | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [a] = await within(5_000, Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }));
    if (!a?.isoCountryCode) return null;
    const join = (parts: (string | null)[]) => [...new Set(parts.filter(Boolean))].join(', ').slice(0, 80);
    return { name: join([a.district, a.city, a.region, a.country]), town: join([a.district, a.city]), country: a.isoCountryCode.toLowerCase(), lat, lng };
  } catch {
    return null; // no address service on this phone, or it is too slow
  }
}
