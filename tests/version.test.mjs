import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewer } from '../src/lib/version.ts';

test('only a higher build number counts as an update', () => {
  assert.equal(isNewer(4, '5\n'), true);
  assert.equal(isNewer(9, '10'), true); // numbers, not text
  assert.equal(isNewer(4, '4\n'), false);
  assert.equal(isNewer(5, '4'), false);
});

test('an error page or a build without a number never shows an update', () => {
  for (const text of ['', 'Not Found', '<html>99</html>', '5.1', '-5', '9999999999']) assert.equal(isNewer(4, text), false, text);
  assert.equal(isNewer(0, '5'), false);
});
