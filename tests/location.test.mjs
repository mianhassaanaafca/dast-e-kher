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
    if (name === './places') return next('./places.ts', context);
    if (name === './places.json') return { ...next(name, context), importAttributes: { type: 'json' } };
    return next(name, context);
  },
});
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
  setUp({ getCurrentPositionAsync: async () => ({ coords: { latitude: 51.5, longitude: -0.1 } }) });
  assert.equal((await overTime(5, () => findMe('en'))).error, 'location_far');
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
