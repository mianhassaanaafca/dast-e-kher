// The master account (migration 0010), in an in-process Postgres.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const [owner, amna, bano] = ['a', 'b', 'c'].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const addItem = async (who, title, more = '') => (await as(who, `insert into public.items (title, category, condition, photos, area, lat, lng, audience) values ($1, 'other', 'good', array[$2], 'Dubai', 25.2, 55.27, $3) returning id`, [title, `${who}/${title}.jpg`, more || 'both']))[0].id;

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
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  for (const id of [owner, amna, bano]) await db.query('insert into auth.users (id) values ($1)', [id]);
  await db.query('insert into public.admins (id) values ($1)', [owner]);
});

test('nobody can make themselves a master, or see who is one', async () => {
  await assert.rejects(as(amna, 'insert into public.admins (id) values ($1)', [amna]), /permission denied/);
  await assert.rejects(as(amna, 'update public.admins set id = $1', [amna]), /permission denied/);
  await assert.rejects(as(amna, 'delete from public.admins'), /permission denied/);
  assert.deepEqual(await as(amna, 'select id from public.admins'), []);
  await assert.rejects(as(null, 'select id from public.admins'), /permission denied/);
  assert.equal((await as(owner, 'select id from public.admins')).length, 1);
});

test('only the master sees every post, also hidden ones and ones for women only', async () => {
  await addItem(amna, 'Fan');
  await addItem(amna, 'Dress', 'female');
  await db.query(`update public.items set status = 'hidden' where title = 'Fan'`);
  await as(bano, `insert into public.needs (title, category, area, lat, lng) values ('School bag', 'other', 'London', 51.5, -0.12)`);
  const titles = async (q = null) => (await as(owner, 'select title from public.all_posts($1)', [q])).map((r) => r.title).sort();
  assert.deepEqual(await titles(), ['Dress', 'Fan', 'School bag']);
  assert.deepEqual(await titles('london'), ['School bag']);
  assert.deepEqual(await titles("' or 1=1 --"), []);
  await assert.rejects(as(amna, 'select * from public.all_posts()'), /not_allowed/);
  await assert.rejects(as(null, 'select * from public.all_posts()'), /permission denied/);
});

test('only the master deletes the posts of others, and gets the photos to remove', async () => {
  const id = await addItem(amna, 'Chair');
  const remove = (who, kind = 'item') => as(who, 'select public.admin_delete_post($1, $2) as photos', [kind, id]);
  await assert.rejects(remove(bano), /not_allowed/);
  await assert.rejects(remove(null), /permission denied/);
  await assert.rejects(remove(owner, 'need'), /not_available/);
  assert.deepEqual((await remove(owner))[0].photos, [`${amna}/Chair.jpg`]);
  await assert.rejects(remove(owner), /not_available/);
  const need = (await as(bano, `insert into public.needs (title, category, area, lat, lng) values ('Table', 'other', 'London', 51.5, -0.12) returning id`))[0].id;
  await as(owner, `select public.admin_delete_post('need', $1)`, [need]);
  assert.equal((await db.query(`select count(*)::int as n from public.needs where id = $1`, [need])).rows[0].n, 0);
});

test('the master can remove photos of posts, never files of chats; others cannot remove photos', async () => {
  await db.query(`insert into storage.objects (bucket_id, name) values ('photos', $1), ('chat', 'x/${amna}/voice.m4a')`, [`${amna}/Chair.jpg`]);
  assert.equal((await as(bano, 'delete from storage.objects returning name')).length, 0);
  assert.deepEqual((await as(owner, 'delete from storage.objects returning name')).map((r) => r.name), [`${amna}/Chair.jpg`]);
});

test('a suspended master loses the power', async () => {
  await db.query('insert into public.suspensions (id) values ($1)', [owner]);
  await assert.rejects(as(owner, 'select * from public.all_posts()'), /not_allowed/);
});

test('three reports suspend a member but never a master', async () => {
  await db.query('delete from public.suspensions');
  const more = ['d', 'e', 'f'].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
  for (const id of more) await db.query('insert into auth.users (id) values ($1)', [id]);
  for (const id of more) for (const about of [owner, bano]) await as(id, `select public.report('user', $1, 'fake')`, [about]);
  assert.deepEqual((await db.query('select id from public.suspensions')).rows, [{ id: bano }]);
  await db.query('delete from public.suspensions');
});

test('phone numbers of any country are refused in posts, ordinary numbers are not', async () => {
  const add = (title) => as(amna, `insert into public.needs (title, category, area, lat, lng) values ($1, 'other', 'London', 51.5, -0.12)`, [title]);
  for (const bad of ['Call +44 7700 900123', 'Fan +971-50-123-4567', 'Fan 0044 7700 900123', 'Fan +1 (415) 555-0132', 'Fan 0300 1234567']) await assert.rejects(add(bad), /contact_details/, bad);
  for (const fine of ['Books 2024 to 2026', 'Fan 220 V, 50 Hz', 'Shoes size 42, 100 percent new', 'iPhone 12 + charger 20 W', 'Model 007 toy car']) await add(fine);
});

test('the helpers behind the rules are not part of the public API and cannot be written to', async () => {
  const names = (await db.query(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`)).rows.map((r) => r.proname);
  assert.deepEqual(names.filter((n) => n !== 'distance_km'), []); // strangers can run nothing
  const open = (await db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)).rows;
  assert.deepEqual(open, []);
  const unsafe = (await db.query(`select proname from pg_proc where prosecdef and pronamespace in ('public'::regnamespace, 'private'::regnamespace) and not coalesce(array_to_string(proconfig, ','), '') like '%search_path=%'`)).rows;
  assert.deepEqual(unsafe, []);
  await assert.rejects(as(null, 'select private.hidden_people()'), /permission denied/);
});

test('everywhere lists posts of the whole world, and nearby still only near ones', async () => {
  const spots = [['Sialkot', 32.49, 74.53], ['Dubai', 25.2, 55.27], ['Auckland', -36.85, 174.76], ['Honolulu', 21.31, -157.86], ['Madrid', 40.42, -3.7]];
  for (const [name, lat, lng] of spots) {
    await db.query("insert into public.needs (user_id, title, category, area, lat, lng) values ($1, $2, 'other', $3, $4, $5)", [amna, 'World ' + name, name, lat, lng]);
    await db.query("insert into public.items (owner, title, category, condition, photos, area, lat, lng) values ($1, $2, 'other', 'good', $3, $4, $5, $6)", [amna, 'World ' + name, [amna + '/a.jpg'], name, lat, lng]);
  }
  for (const [name, lat, lng] of spots) for (const list of ['items', 'needs']) {
    const titles = async (km, extra = '') => (await as(owner, `select title from public.nearby_${list}($1, $2, $3${extra})`, [lat, lng, km])).map((r) => r.title).filter((t) => t.startsWith('World ')).sort();
    assert.deepEqual(await titles(20000), spots.map((s) => 'World ' + s[0]).sort(), name); // from any place on earth
    assert.deepEqual(await titles(25), ['World ' + name]);
    assert.deepEqual(await titles(20000, ", cat => 'books'"), []);
  }
  const near = await as(owner, 'select title from public.nearby_items(25.2, 55.27, 20000, by_distance => true)');
  assert.equal(near.map((r) => r.title).filter((t) => t.startsWith('World '))[0], 'World Dubai');
  await db.query("update public.items set status = 'hidden' where title = 'World Madrid'");
  assert.ok(!(await as(owner, 'select title from public.nearby_items(25.2, 55.27, 20000)')).some((r) => r.title === 'World Madrid'));
});
