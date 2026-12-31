import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TILE, drag, tiles, toPosition, toView, zoomBy } from '../src/lib/map.ts';

const near = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} is not near ${b}`);

test('a place on the map turns back into the same position', () => {
  for (const [lat, lng] of [[32.33, 74.35], [24.86, 67], [35.92, 74.31], [51.5, -0.12], [-33.87, 151.2], [21.3, -157.86]]) {
    const back = toPosition(toView(lat, lng, 12));
    near(back.lat, lat, 1e-6);
    near(back.lng, lng, 1e-6);
  }
});

test('uses the same picture numbers as OpenStreetMap', () => {
  // Worked out by hand with OpenStreetMap's own formula for Daska at zoom 12.
  const middle = tiles(toView(32.3338, 74.3521, 12), 2, 2).map((t) => t.key);
  const x = Math.floor(((74.3521 + 180) / 360) * 4096);
  const rad = (32.3338 * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * 4096);
  assert.ok(middle.includes(`12/${x}/${y}`));
});

test('the pictures cover the whole screen without gaps, and no more than needed', () => {
  const [w, h] = [390, 640];
  for (const zoom of [5, 9, 15]) {
    const all = tiles(toView(31.5, 74.3, zoom), w, h);
    assert.ok(Math.min(...all.map((t) => t.left)) <= 0 && Math.max(...all.map((t) => t.left)) + TILE >= w);
    assert.ok(Math.min(...all.map((t) => t.top)) <= 0 && Math.max(...all.map((t) => t.top)) + TILE >= h);
    assert.ok(all.every((t) => t.left > -TILE && t.left < w && t.top > -TILE && t.top < h));
    assert.equal(new Set(all.map((t) => t.key)).size, all.length);
  }
});

test('dragging right shows what is to the west; the map goes round the world and stays within its zoom', () => {
  const start = toView(31.5, 74.3, 10);
  assert.ok(toPosition(drag(start, 100, 0)).lng < 74.3);
  assert.ok(toPosition(drag(start, 0, 100)).lat > 31.5);
  const south = toPosition(drag(start, 0, -1e9));
  assert.ok(south.lat < -84 && south.lat > -86);
  // Past the date line: from Fiji eastwards to Samoa.
  const samoa = toPosition(drag(toView(-14, 179, 8), -(9 / 360) * TILE * 2 ** 8, 0));
  near(samoa.lng, -172, 1e-6);
  for (const tile of tiles(toView(80, 179.9, 2), 1500, 900)) assert.match(tile.url, /\/2\/[0-3]\/[0-3]\.png$/); // never asks for pictures that do not exist
  assert.equal(zoomBy(start, 99).zoom, 15);
  assert.equal(zoomBy(start, -99).zoom, 2);
});
