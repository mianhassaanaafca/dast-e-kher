import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseContact } from '../src/lib/contact.ts';
import { errorKey, translate } from '../src/lib/i18n.ts';

test('phone numbers become international', () => {
  for (const typed of ['0300 1234567', '0300-1234567', '+92 300 1234567', '00923001234567', '923001234567'])
    assert.equal(parseContact('phone', typed)?.value, '+923001234567', typed);
  assert.equal(parseContact('phone', '+44 7911 123456')?.value, '+447911123456');
  for (const typed of ['', '12345', '0300 12345', 'hello']) assert.equal(parseContact('phone', typed), null, typed);
});

test('emails are checked and tidied', () => {
  assert.equal(parseContact('email', ' Sara@Example.com ')?.value, 'sara@example.com');
  for (const typed of ['', 'sara', 'sara@', 'a b@c.com']) assert.equal(parseContact('email', typed), null, typed);
});

test('errors get a clear message', () => {
  assert.equal(errorKey(new Error('bad_code')), 'e_bad_code');
  assert.equal(errorKey(new Error('For security purposes, you can only request this after 30 seconds.')), 'e_rate');
  assert.equal(errorKey(new Error('invalid geolocation input')), 'e_generic');
  assert.match(translate('ur', 'within', { n: 5 }), /^5/);
});
