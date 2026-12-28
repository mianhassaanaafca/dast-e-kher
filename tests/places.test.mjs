import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAdult, parseBirth } from '../src/lib/birth.ts';

const provinces = JSON.parse(readFileSync(new URL('../src/lib/places.json', import.meta.url), 'utf8'));

test('every district has tehsils, names are unique and positions are in Pakistan', () => {
  const districts = provinces.flatMap((p) => p.districts);
  assert.equal(new Set(districts.map((d) => d.en)).size, districts.length);
  for (const d of districts) {
    assert.ok(d.tehsils.length, d.en);
    assert.equal(new Set(d.tehsils.map((t) => t[0])).size, d.tehsils.length, d.en);
    for (const [en, , lat, lng] of d.tehsils) {
      assert.ok(en.length > 1 && en.length <= 60 && !/tehsil|\||\(/i.test(en), `${en}, ${d.en}`);
      assert.ok(lat > 23 && lat < 37.5 && lng > 60 && lng < 78, `${en}, ${d.en}`);
    }
  }
  assert.deepEqual(districts.find((d) => d.en === 'Sialkot').tehsils.map((t) => t[0]).sort(), ['Daska', 'Pasrur', 'Sambrial', 'Sialkot']);
});

test('birth dates: real dates only, Urdu digits too, and 18 or older', () => {
  assert.equal(parseBirth('5', '02', '1995'), '1995-02-05');
  assert.equal(parseBirth('۵', '۲', '۱۹۹۵'), '1995-02-05');
  for (const bad of [['31', '2', '1995'], ['', '', ''], ['5', '13', '1995'], ['5', '2', '95'], ['a', '2', '1995']]) assert.equal(parseBirth(...bad), null, bad.join('/'));
  const today = new Date(2026, 11, 28);
  assert.equal(isAdult('2008-12-28', today), true);
  assert.equal(isAdult('2008-12-29', today), false);
});
