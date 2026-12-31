// The person on the screen is always the person who is signed in, whatever order the answers come in.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWho } from '../src/lib/who.ts';

const [first, second] = [{ id: 'first' }, { id: 'second' }];
const settle = () => new Promise(setImmediate);
/** A server whose answers are given by hand, and what the screen showed. */
function setUp() {
  const answers = { first: [], second: [] };
  const shown = [];
  const who = createWho((user) => new Promise((done) => answers[user.id].push(() => done(`details of ${user.id}`))), (me) => shown.push(me));
  return { who, shown, answer: async (id) => { answers[id].shift()(); await settle(); }, asked: () => answers.first.length + answers.second.length };
}

test('a late answer about the first account never covers the second', async () => {
  const { who, shown, answer } = setUp();
  who.follow(first);
  who.follow(null);
  who.follow(second);
  await answer('second');
  await answer('first'); // slow internet: arrives last
  assert.equal(shown.at(-1), 'details of second');
  assert.ok(!shown.includes('details of first'));
});

test('switching takes the old details down at once', async () => {
  const { who, shown, answer } = setUp();
  who.follow(first);
  await answer('first');
  who.follow(second);
  assert.equal(shown.at(-1), undefined);
  await answer('second');
  assert.deepEqual(shown, ['details of first', undefined, 'details of second']);
});

test('a switch that was missed is noticed at the next request, once', async () => {
  const { who, shown, answer, asked } = setUp();
  who.follow(first);
  await answer('first');
  who.check(first);
  assert.equal(asked(), 0);
  who.check(second);
  who.check(second);
  assert.equal(asked(), 1);
  await answer('second');
  assert.equal(shown.at(-1), 'details of second');
});

test('signing out while details load shows nobody', async () => {
  const { who, shown, answer } = setUp();
  who.follow(first);
  who.follow(null);
  await answer('first');
  assert.deepEqual(shown, [null]);
});
