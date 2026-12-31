// Finding the person's place, with a pretend phone and a pretend browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mock, test } from 'node:test';

const phone = {};
const Platform = { OS: 'android' };
globalThis.fakes = { phone, Platform };
const fake = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const names = ['requestForegroundPermissionsAsync', 'enableNetworkProviderAsync', 'hasServicesEnabledAsync', 'getCurrentPositionAsync', 'getLastKnownPositionAsync', 'reverseGeocodeAsync'];
registerHooks({
  resolve(name, context, next) {
    if (name === 'react-native') return { url: fake('export const { Platform } = globalThis.fakes;'), shortCircuit: true };
    if (name === 'expo-location') return { url: fake(`export const Accuracy = { Balanced: 3, High: 4 };${names.map((n) => `export const ${n} = (o) => globalThis.fakes.phone.${n}(o);`).join('')}`), shortCircuit: true };
    if (name === './places' || name === './world') return next(`${name}.ts`, context);
    if (name === './places.json') return { ...next(name, context), importAttributes: { type: 'json' } };
    return next(name, context);
  },
});
// OpenStreetMap's place service. A test sets `osm` to what it answers.
let osm = () => ({ error: 'nothing here' });
const sent = [];
globalThis.fetch = async (url) => { sent.push(String(url)); return { ok: true, json: async () => osm(String(url)) }; };
const { findMe, exactPosition } = await import('../src/lib/location.ts');

const DASKA = { latitude: 32.3338, longitude: 74.3521 };
const never = () => new Promise(() => {});
const setUp = (parts) => Object.assign(phone, {
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  enableNetworkProviderAsync: async () => {},
  hasServicesEnabledAsync: async () => true,
  getCurrentPositionAsync: async () => ({ coords: DASKA }),
  getLastKnownPositionAsync: async () => null,
  reverseGeocodeAsync: async () => [],
}, parts);
/** Runs the work while pretend time passes, a second at a time. */
async function overTime(seconds, start) {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let end;
    start().then((value) => (end = { value }), (e) => (end = { error: e.message }));
    for (let s = 0; s < seconds && !end; s++) {
      for (let i = 0; i < 20; i++) await null;
      await new Promise(setImmediate);
      if (!end) mock.timers.tick(1000);
    }
    await new Promise(setImmediate);
    return end ?? 'still waiting';
  } finally {
    mock.timers.reset();
  }
}
const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

test('phone: finds the tehsil and keeps only a rough position', async () => {
  setUp();
  const { value } = await overTime(5, () => findMe('en'));
  assert.deepEqual(value, { area: 'Daska, Sialkot', district: 'Sialkot', tehsil: 'Daska', lat: 32.33, lng: 74.35 });
});

test('phone: taking a minute to answer the questions is fine', async () => {
  setUp({ requestForegroundPermissionsAsync: () => later(60_000, { granted: true }), enableNetworkProviderAsync: () => later(60_000) });
  assert.equal((await overTime(130, () => findMe('en'))).value?.tehsil, 'Daska');
});

test('phone: tries GPS when Wi-Fi finds nothing, then the last known place', async () => {
  setUp({ getCurrentPositionAsync: ({ accuracy }) => (accuracy === 4 ? Promise.resolve({ coords: DASKA }) : never()) });
  assert.equal((await overTime(60, () => findMe('en'))).value?.tehsil, 'Daska');
  setUp({ getCurrentPositionAsync: () => Promise.reject(new Error('unavailable')), getLastKnownPositionAsync: async ({ maxAge }) => (maxAge > 3_600_000 ? { coords: DASKA } : null) });
  assert.equal((await overTime(60, () => findMe('en'))).value?.tehsil, 'Daska');
});

test('phone: a slow address service does not hold things up', async () => {
  setUp({ reverseGeocodeAsync: never });
  assert.equal((await overTime(10, () => findMe('en'))).value?.area, 'Daska, Sialkot');
});

test('phone: says what is wrong', async () => {
  setUp({ requestForegroundPermissionsAsync: async () => ({ granted: false }) });
  assert.equal((await overTime(5, () => findMe('en'))).error, 'location_denied');
  setUp({ enableNetworkProviderAsync: () => Promise.reject(new Error('no')), hasServicesEnabledAsync: async () => false });
  assert.equal((await overTime(5, () => findMe('en'))).error, 'location_off');
  setUp({ getCurrentPositionAsync: never });
  assert.equal((await overTime(60, () => findMe('en'))).error, 'location');
});

test('sending an exact position never uses an old or rough one', async () => {
  const asked = [];
  setUp({ getCurrentPositionAsync: never, getLastKnownPositionAsync: async (o) => (asked.push(o), null) });
  assert.equal((await overTime(60, () => exactPosition())).error, 'position');
  assert.deepEqual(asked, [{ maxAge: 120_000, requiredAccuracy: 150 }]);
  setUp();
  assert.deepEqual((await overTime(5, () => exactPosition())).value, { lat: 32.3338, lng: 74.3521 });
});

test('browser: waits for a slow answer, tries twice, and knows a refusal from a weak signal', async () => {
  Platform.OS = 'web';
  const browser = (state, ask) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { permissions: { query: async () => ({ state }) }, geolocation: { getCurrentPosition: ask } } });
  const fail = (code) => ({ code, PERMISSION_DENIED: 1 });
  browser('prompt', (ok) => setTimeout(() => ok({ coords: DASKA }), 60_000));
  assert.equal((await overTime(70, () => findMe('en'))).value?.tehsil, 'Daska');
  browser('granted', (ok, no, o) => (o.enableHighAccuracy ? ok({ coords: DASKA }) : no(fail(2))));
  assert.equal((await overTime(5, () => findMe('en'))).value?.tehsil, 'Daska');
  browser('granted', (ok, no, o) => (o.maximumAge > 3_600_000 ? ok({ coords: DASKA }) : no(fail(3))));
  assert.equal((await overTime(5, () => findMe('en'))).value?.tehsil, 'Daska');
  assert.equal((await overTime(5, () => exactPosition())).error, 'position'); // an old place is never sent as the exact one
  browser('granted', (ok, no) => no(fail(2)));
  assert.equal((await overTime(5, () => findMe('en'))).error, 'location');
  let times = 0;
  browser('prompt', (ok, no) => (times++, no(fail(1))));
  assert.equal((await overTime(5, () => findMe('en'))).error, 'location_denied');
  assert.equal(times, 1);
  browser('granted', () => {});
  assert.equal((await overTime(60, () => findMe('en'))).error, 'location');
});

test('anywhere in the world: a town and country instead of a tehsil', async () => {
  Platform.OS = 'android';
  const at = (latitude, longitude) => ({ getCurrentPositionAsync: async () => ({ coords: { latitude, longitude } }) });
  setUp({ ...at(51.50735, -0.12776), reverseGeocodeAsync: async () => [{ district: null, city: 'London', region: 'England', country: 'United Kingdom', isoCountryCode: 'GB' }] });
  assert.deepEqual((await overTime(5, () => findMe('en'))).value, { area: 'London, England, United Kingdom', lat: 51.51, lng: -0.13 });
  // Amritsar is close to Lahore, but it is not in Pakistan.
  osm = () => ({ name: 'Amritsar', address: { state: 'Punjab', country: 'India', country_code: 'in' }, lat: '31.63', lon: '74.87' });
  setUp(at(31.6340, 74.8723));
  sent.length = 0;
  assert.deepEqual((await overTime(5, () => findMe('en'))).value, { area: 'Amritsar, Punjab, India', lat: 31.63, lng: 74.87 });
  assert.match(sent[0], /lat=31\.63&lon=74\.87&/); // only the rough position is sent
});

test('the place service being away does not stop anyone', async () => {
  osm = () => { throw new Error('away'); };
  setUp();
  assert.equal((await overTime(5, () => findMe('en'))).value?.tehsil, 'Daska');
  setUp({ getCurrentPositionAsync: async () => ({ coords: { latitude: -33.87, longitude: 151.21 } }) });
  assert.deepEqual((await overTime(5, () => findMe('en'))).value, { area: '', lat: -33.87, lng: 151.21 }); // the person types the area
});

test('town search: Pakistan gets its tehsil, doubles go, and strange input is sent safely', async () => {
  const { searchWorld, toWorldPlace } = await import('../src/lib/world.ts');
  const row = (name, country, country_code, lat, lon) => ({ name, lat, lon, address: { country, country_code } });
  osm = () => [row('Dubai', 'United Arab Emirates', 'ae', '25.2647', '55.2924'), row('Dubai', 'United Arab Emirates', 'ae', '25.2', '55.3'), row('Daska', 'Pakistan', 'pk', '32.33', '74.35')];
  sent.length = 0;
  const spots = await searchWorld(' a&limit=999#x ', 'en');
  assert.match(sent[0], /q=a%26limit%3D999%23x&/);
  assert.deepEqual(spots.map((s) => toWorldPlace(s, 'en')), [{ area: 'Dubai, United Arab Emirates', lat: 25.26, lng: 55.29 }, { area: 'Daska, Sialkot', district: 'Sialkot', tehsil: 'Daska', lat: 32.33, lng: 74.35 }]);
  osm = () => { throw new Error('away'); };
  await assert.rejects(searchWorld('Dubai', 'en'), /place_search/);
});
