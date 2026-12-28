import * as Location from 'expo-location';
import { Platform } from 'react-native';
import type { Lang } from './i18n';
import { nearestTehsil, toPlace } from './places';
import type { Place } from './types';

const round = (n: number) => Math.round(n * 100) / 100; // about 1 km

/** Fails with the "choose your tehsil instead" message if the work fails or takes too long. */
function within<R>(ms: number, work: Promise<R>): Promise<R> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('location'));
    setTimeout(fail, ms);
    work.then(resolve, fail);
  });
}

async function locate(accuracy: Location.Accuracy) {
  // On a computer this call can wait for ever when the system has no location service. On a phone it
  // waits for the person to answer the question, so there it gets no time limit.
  const asking = Location.requestForegroundPermissionsAsync();
  const permission = await (Platform.OS === 'web' ? within(20_000, asking) : asking);
  if (!permission.granted) throw new Error('location_denied');
  const position = await within(15_000, Location.getCurrentPositionAsync({ accuracy }));
  return position.coords;
}

/** The exact position, for sending in a chat. Call it only after the person has agreed. */
export async function exactPosition(): Promise<{ lat: number; lng: number }> {
  try {
    const { latitude, longitude } = await locate(Location.Accuracy.High);
    return { lat: latitude, lng: longitude };
  } catch {
    throw new Error('position');
  }
}

/** Asks for permission, then returns a rough position and the closest tehsil. The exact position never leaves this function. */
export async function findMe(lang: Lang): Promise<Place> {
  const coords = await locate(Location.Accuracy.Balanced);
  const lat = round(coords.latitude);
  const lng = round(coords.longitude);
  const near = nearestTehsil(lat, lng);
  if (!near) throw new Error('location');
  const place = { ...toPlace(near.district, near.tehsil, lang), lat, lng };
  return { ...place, area: (await nameArea(lat, lng)) || place.area };
}

async function nameArea(lat: number, lng: number): Promise<string> {
  if (Platform.OS === 'web') return '';
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    return [...new Set([a?.district, a?.city].filter(Boolean))].join(', ').slice(0, 80);
  } catch {
    return ''; // no address service on this phone
  }
}
