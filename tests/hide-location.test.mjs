import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hideLocation } from '../src/lib/hide-location.ts';

const hide = (text) => {
  const bytes = new TextEncoder().encode(text);
  return [hideLocation(bytes), new TextDecoder().decode(bytes)];
};

test('the place a video was filmed is blanked, for Android and iPhone', () => {
  assert.deepEqual(hide('xyz+33.7215+073.0563/moov'), [1, 'xyz+00.0000+000.0000/moov']);
  assert.deepEqual(hide('data+33.7215-073.0563+540.123/end'), [1, 'data+00.0000-000.0000+000.000/end']);
});

test('nothing else in the file changes', () => {
  for (const text of ['+33.72 and more bytes', 'a+b-c/ 12.34/56', '+33.7215+073.0563 no end mark']) assert.deepEqual(hide(text), [0, text]);
});
