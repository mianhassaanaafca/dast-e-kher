import * as Location from 'expo-location';
import { Platform } from 'react-native';
import type { Place } from './types';

export const CITIES: { en: string; ur: string; lat: number; lng: number }[] = [
  { en: 'Islamabad', ur: 'اسلام آباد', lat: 33.6844, lng: 73.0479 },
  { en: 'Rawalpindi', ur: 'راولپنڈی', lat: 33.5651, lng: 73.0169 },
  { en: 'Lahore', ur: 'لاہور', lat: 31.5204, lng: 74.3587 },
  { en: 'Karachi', ur: 'کراچی', lat: 24.8607, lng: 67.0011 },
  { en: 'Peshawar', ur: 'پشاور', lat: 34.0151, lng: 71.5249 },
  { en: 'Quetta', ur: 'کوئٹہ', lat: 30.1798, lng: 66.975 },
  { en: 'Faisalabad', ur: 'فیصل آباد', lat: 31.4504, lng: 73.135 },
  { en: 'Multan', ur: 'ملتان', lat: 30.1575, lng: 71.5249 },
  { en: 'Gujranwala', ur: 'گوجرانوالہ', lat: 32.1877, lng: 74.1945 },
  { en: 'Sialkot', ur: 'سیالکوٹ', lat: 32.4945, lng: 74.5229 },
  { en: 'Hyderabad', ur: 'حیدرآباد', lat: 25.396, lng: 68.3578 },
  { en: 'Bahawalpur', ur: 'بہاولپور', lat: 29.3956, lng: 71.6836 },
  { en: 'Sargodha', ur: 'سرگودھا', lat: 32.0836, lng: 72.6711 },
  { en: 'Abbottabad', ur: 'ایبٹ آباد', lat: 34.1688, lng: 73.2215 },
  { en: 'Mardan', ur: 'مردان', lat: 34.1986, lng: 72.0404 },
  { en: 'Muzaffarabad', ur: 'مظفرآباد', lat: 34.37, lng: 73.4711 },
];

const round = (n: number) => Math.round(n * 100) / 100; // about 1 km

/** Fails with the "choose a city instead" message if the work fails or takes too long. */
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

/** Asks for permission, then returns a rough position. The exact one never leaves this function. */
export async function findMe(): Promise<Place> {
  const coords = await locate(Location.Accuracy.Balanced);
  const lat = round(coords.latitude);
  const lng = round(coords.longitude);
  return { lat, lng, area: await nameArea(lat, lng) };
}

async function nameArea(lat: number, lng: number): Promise<string> {
  if (Platform.OS !== 'web') {
    try {
      const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      const name = [...new Set([a?.district, a?.city].filter(Boolean))].join(', ');
      if (name) return name.slice(0, 80);
    } catch {
      // No address service on this phone; fall back to the nearest city.
    }
  }
  const near = CITIES.find((c) => Math.abs(c.lat - lat) < 0.25 && Math.abs(c.lng - lng) < 0.25);
  return near?.en ?? '';
}
