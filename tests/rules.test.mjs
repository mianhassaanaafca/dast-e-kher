// Closing, places, views, private details, who sees a post, and suspension (migration 0006), in an in-process Postgres.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const [amna, bano, danish, eman] = ['a', 'b', 'c', 'd'].map((n) => `00000000-0000-0000-0000-00000000000${n}`);

async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const post = (uid, extra = {}) => {
  const row = { title: 'Sewing machine', category: 'other', condition: 'good', photos: [`${uid}/p.jpg`], area: 'Daska', lat: 32.33, lng: 74.35, ...extra };
  const keys = Object.keys(row);
  return as(uid, `insert into public.items (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row)).then((r) => r[0]);
};
const sees = async (uid, id) => (await as(uid, 'select id from public.items where id = $1', [id])).length === 1;
const read = (name) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table storage.buckets (id text, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text, created_at timestamptz default now());
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth, storage, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`);
  const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort();
  for (const f of files.slice(0, 5)) await db.exec(read(f));
  for (const id of [amna, bano, danish, eman]) await db.query('insert into auth.users (id) values ($1)', [id]);
  await post(eman, { title: 'Old toy box', category: 'kids' }); // something that was there before the update
  for (const f of files.slice(5)) await db.exec(read(f));
});

test('Kids is gone: old posts, and posts from older apps, go under Other', async () => {
  assert.deepEqual((await db.query('select distinct category from public.items')).rows, [{ category: 'other' }]);
  const it = await post(eman, { category: 'kids' });
  assert.equal(it.category, 'other');
  await as(eman, 'delete from public.items');
});

test('new accounts give male or female and a birth date once, and only they can read it', async () => {
  const save = 'select public.save_profile($1, $2, $3)';
  const years = (n) => `${new Date().getUTCFullYear() - n}-01-01`;
  await assert.rejects(as(amna, save, ['Amna', 'female', years(17)]), /under_18/);
  assert.equal((await as(amna, 'select name from public.profiles where id = $1', [amna]))[0].name, ''); // nothing half-saved
  await assert.rejects(as(amna, save, ['Amna', 'other', years(30)]), /check constraint/);
  await as(amna, save, ['Amna', 'female', years(30)]);
  await as(bano, save, ['Bano', 'female', years(40)]);
  await as(danish, save, ['Danish', 'male', years(25)]);
  assert.equal((await as(danish, 'select * from public.private_details')).length, 1);
  await assert.rejects(as(danish, `update public.private_details set gender = 'female'`), /permission denied/);
  await as(danish, save, ['Danish', 'female', years(25)]); // a second save changes only the name
  assert.equal((await as(danish, 'select gender from public.private_details'))[0].gender, 'male');
  await assert.rejects(as(null, 'select * from public.private_details'), /permission denied/);
});

test('a post for women is invisible to men in every way', async () => {
  const women = await post(amna, { audience: 'female' });
  const men = await post(danish, { audience: 'male', title: 'Mens shoes' });
  assert.deepEqual([await sees(amna, women.id), await sees(bano, women.id), await sees(danish, women.id), await sees(eman, women.id)], [true, true, false, false]);
  assert.deepEqual([await sees(danish, men.id), await sees(bano, men.id)], [true, false]);
  const near = async (uid) => (await as(uid, 'select id from public.nearby_items(32.33, 74.35, 10)')).map((r) => r.id);
  assert.ok(!(await near(danish)).includes(women.id));
  assert.ok((await near(bano)).includes(women.id));
  await assert.rejects(as(danish, `insert into public.requests (item_id, note) values ($1, 'please')`, [women.id]), /row-level security/);
  await as(danish, 'select public.view_item($1)', [women.id]);
  assert.equal((await as(amna, 'select views from public.items where id = $1', [women.id]))[0].views, 0);
  await as(amna, 'delete from public.items');
  await as(danish, 'delete from public.items');
});

test('views count each person once, never the owner, and nobody can see who', async () => {
  const it = await post(amna);
  for (const who of [bano, bano, danish, amna]) await as(who, 'select public.view_item($1)', [it.id]);
  assert.equal((await as(amna, 'select views from public.items where id = $1', [it.id]))[0].views, 2);
  await assert.rejects(as(amna, 'select * from public.item_views'), /permission denied/);
  await assert.rejects(post(amna, { views: 99 }), /permission denied/);
  await as(amna, 'delete from public.items');
});

// The API sees a table as a link between two others when its primary key contains a reference to each. A second link
// between the same two makes every query that joins them fail, as opening a post did after 0006.
test('no table is a hidden second link that stops posts from opening', async () => {
  const { rows } = await db.query(`select k.conrelid::regclass::text as name from pg_constraint k
    join pg_constraint f on f.conrelid = k.conrelid and f.contype = 'f' and f.conkey <@ k.conkey
    where k.contype = 'p' and k.connamespace = 'public'::regnamespace group by 1 having count(*) > 1`);
  assert.deepEqual(rows.map((r) => r.name.replace('public.', '')), ['blocks']); // the app names the link it wants there
});
test('lists by tehsil and by district, with distance only for posts that have none', async () => {
  const lamp = (title, extra) => post(bano, { title: `${title} lamp`, ...extra });
  await lamp('Daska', { district: 'Sialkot', tehsil: 'Daska' });
  await lamp('Pasrur', { district: 'Sialkot', tehsil: 'Pasrur', lat: 32.26, lng: 74.66 });
  await lamp('Lahore', { district: 'Lahore', tehsil: 'Model Town', lat: 31.48, lng: 74.32 });
  await lamp('Old');
  const list = async (d, t) => (await as(danish, 'select title from public.nearby_items(32.33, 74.35, 25, null, null, false, $1, $2) order by 1', [d, t])).map((r) => r.title);
  assert.deepEqual(await list('Sialkot', 'Daska'), ['Daska lamp', 'Old lamp']);
  assert.deepEqual(await list('Sialkot', null), ['Daska lamp', 'Old lamp', 'Pasrur lamp']);
  assert.deepEqual(await list(null, null), ['Daska lamp', 'Old lamp']); // by distance, 25 km
  // The call that already installed apps make.
  assert.equal((await as(danish, `select * from public.nearby_items(my_lat => 32.33, my_lng => 74.35, radius_km => 25, cat => null, q => 'old', by_distance => true)`)).length, 1);
  await as(bano, `insert into public.needs (title, category, area, lat, lng, district, tehsil) values ('School bag', 'other', 'Pasrur', 32.26, 74.66, 'Sialkot', 'Pasrur')`);
  assert.equal((await as(danish, `select * from public.nearby_needs(32.33, 74.35, 25, null, 'Sialkot')`)).length, 1);
  assert.equal((await as(danish, `select * from public.nearby_needs(32.33, 74.35, 25, null, 'Sialkot', 'Daska')`)).length, 0);
  await as(bano, 'delete from public.items');
});

test('open, reserved, given; reserved posts stay in the list and closed ones leave it', async () => {
  const it = await post(amna, { title: 'Blue kettle' });
  const status = async () => (await as(danish, 'select status from public.nearby_items(32.33, 74.35, 10)')).map((r) => r.status);
  const [r] = await as(bano, `insert into public.requests (item_id, note) values ($1, 'for tea') returning id`, [it.id]);
  assert.deepEqual(await status(), ['available']);
  await as(amna, 'select public.choose_request($1)', [r.id]);
  assert.deepEqual(await status(), ['reserved']);
  await assert.rejects(as(bano, 'select public.close_item($1)', [it.id]), /not_allowed/);
  await as(amna, 'select public.close_item($1)', [it.id]); // given to someone outside the app after all
  assert.deepEqual(await status(), []);
  assert.equal((await as(bano, 'select status from public.requests where id = $1', [r.id]))[0].status, 'declined');
  assert.ok((await as(amna, 'select closed_at from public.items where id = $1', [it.id]))[0].closed_at);
  await assert.rejects(as(amna, 'select public.close_item($1)', [it.id]), /not_allowed/);
});

test('a request can be cancelled by the person who asked, and only while it is open', async () => {
  const it = await post(amna, { title: 'Red bucket' });
  const ask = async (who) => (await as(who, `insert into public.requests (item_id, note) values ($1, 'for water') returning id`, [it.id]))[0].id;
  const cancel = (who, id) => as(who, 'select public.cancel_request($1)', [id]);
  const left = async () => (await db.query('select user_id from public.requests where item_id = $1 order by 1', [it.id])).rows.map((r) => r.user_id);
  const status = async () => (await db.query('select status from public.items where id = $1', [it.id])).rows[0].status;
  const one = await ask(bano);
  await ask(danish);
  for (const who of [danish, amna]) await assert.rejects(cancel(who, one), /not_allowed/);
  await assert.rejects(cancel(null, one), /permission denied/);
  await cancel(bano, one);
  assert.deepEqual(await left(), [danish]);
  await assert.rejects(cancel(bano, one), /not_allowed/);
  const again = await ask(bano); // may ask again after changing their mind
  await as(amna, 'select public.choose_request($1)', [again]);
  assert.equal(await status(), 'reserved');
  await cancel(bano, again); // chosen, then not needed: the item opens again
  assert.equal(await status(), 'available');
  const third = await ask(bano);
  await as(amna, 'select public.choose_request($1)', [third]);
  await as(amna, 'select public.reopen_item($1)', [it.id]);
  await assert.rejects(cancel(bano, third), /not_available/); // declined stays declined
  const [d] = (await db.query('select id from public.requests where item_id = $1 and user_id = $2', [it.id, danish])).rows;
  await as(amna, 'select public.choose_request($1)', [d.id]);
  await as(amna, 'select public.mark_given($1)', [it.id]);
  await assert.rejects(cancel(danish, d.id), /not_available/);
  await db.query('delete from public.chats where item_id = $1', [it.id]); // the next test counts conversations
  await as(amna, 'delete from public.items where id = $1', [it.id]);
});

test('closed posts are removed after 3 days, never sooner, and only by the server', async () => {
  const [it] = (await db.query(`select id from public.items where title = 'Blue kettle'`)).rows;
  const due = async () => (await db.query('select * from public.old_closed_items()')).rows;
  const exists = async (id) => (await db.query('select 1 from public.items where id = $1', [id])).rows.length === 1;
  const remove = (id) => db.query('select public.remove_closed_item($1)', [id]);
  assert.deepEqual(await due(), []);
  await remove(it.id);
  assert.equal(await exists(it.id), true);
  await db.query(`update public.items set closed_at = now() - interval '3 days 1 hour' where id = $1`, [it.id]);
  assert.deepEqual(await due(), [{ id: it.id, photos: [`${amna}/p.jpg`] }]);
  for (const who of [amna, null]) {
    await assert.rejects(as(who, 'select * from public.old_closed_items()'), /permission denied/);
    await assert.rejects(as(who, 'select public.remove_closed_item($1)', [it.id]), /permission denied/);
  }
  await remove(it.id);
  assert.equal(await exists(it.id), false);
  assert.equal((await as(bano, 'select * from public.my_chats()')).length, 1); // the conversation is kept
  const open = await post(amna);
  await db.query(`update public.items set closed_at = now() - interval '9 days' where id = $1`, [open.id]);
  await remove(open.id);
  assert.equal(await exists(open.id), true); // an open post can never be removed this way
});

test('three different people reporting someone suspends the account, until it is lifted', async () => {
  const fan = await post(danish, { title: 'Table fan' });
  const clock = await post(danish, { title: 'Wall clock' });
  const report = (who, kind, id) => as(who, 'select public.report($1, $2, $3)', [kind, id, 'scam']);
  const suspended = async () => (await as(danish, 'select * from public.suspensions')).length === 1;
  await assert.rejects(report(danish, 'user', danish), /not_allowed/);
  await report(amna, 'user', danish);
  await report(amna, 'item', fan.id);
  await report(amna, 'item', clock.id); // one person, three reports
  await report(bano, 'item', fan.id);
  assert.equal(await suspended(), false);
  await report(eman, 'item', clock.id);
  assert.equal(await suspended(), true);
  assert.equal(await sees(amna, fan.id), false);
  await assert.rejects(post(danish), /row-level security/);
  await assert.rejects(as(danish, `insert into public.needs (title, category, area, lat, lng) values ('Need a chair', 'other', 'Daska', 32, 74)`), /row-level security/);
  await assert.rejects(as(danish, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${danish}/x.jpg`]), /row-level security/);
  assert.equal((await as(danish, 'select * from public.items where owner <> $1', [danish])).length, 0);
  await assert.rejects(report(danish, 'user', amna), /not_allowed/);
  await assert.rejects(as(danish, 'delete from public.suspensions'), /permission denied/);
  assert.equal((await as(amna, 'select * from public.suspensions')).length, 0); // others are not told
  await db.query('update public.reports set resolved = true where about = $1', [danish]);
  await db.query('delete from public.suspensions where id = $1', [danish]);
  assert.equal(await sees(amna, fan.id), true);
});
