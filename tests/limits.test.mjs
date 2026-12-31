// Limits, pages, saving once and backups (migration 0009), in an in-process Postgres.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const [amna, bano, danish] = ['a', 'b', 'c'].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
const uuid = (n) => `11111111-0000-0000-0000-${String(n).padStart(12, '0')}`;

async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
/** Rows that were there already, made by the server a while ago. */
const seed = (n, hours = 48) => db.query(`insert into public.items (id, owner, title, category, condition, photos, area, lat, lng, created_at)
  select ('11111111-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, $1::uuid, 'Thing ' || g, 'other', 'good', array[$1::text || '/p.jpg'], 'Daska', 32.33, 74.35, now() - make_interval(hours => $3, mins => g)
  from generate_series(1, $2) g`, [amna, n, hours]);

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
  for (const id of [amna, bano, danish]) await db.query('insert into auth.users (id) values ($1)', [id]);
  await seed(60);
});

test('lists come in pages that do not overlap, and older apps still get everything', async () => {
  const page = async (extra) => (await as(bano, `select id from public.nearby_items(my_lat => 32.33, my_lng => 74.35, radius_km => 10${extra})`)).map((r) => r.id);
  const pages = [await page(', skip => 0, take => 24'), await page(', skip => 24, take => 24'), await page(', skip => 48, take => 24')];
  assert.deepEqual(pages.map((p) => p.length), [24, 24, 12]);
  assert.equal(new Set(pages.flat()).size, 60);
  assert.deepEqual(await page(''), pages.flat()); // the call older apps make
  assert.equal((await page(', skip => -5, take => 100000')).length, 60); // odd numbers do no harm
  await assert.rejects(as(null, 'select * from public.nearby_items(32.33, 74.35, 10)'), /permission denied/);
  await assert.rejects(as(null, 'select * from public.nearby_needs(32.33, 74.35, 10)'), /permission denied/);
});

test('posting twice with the same id saves one post, and only your own', async () => {
  const add = (who) => as(who, `insert into public.needs (id, title, category, area, lat, lng) values ($1, 'Study table', 'furniture', 'Daska', 32.33, 74.35)`, [uuid(900)]);
  await add(bano);
  await assert.rejects(add(bano), /duplicate key/);
  await assert.rejects(add(danish), /duplicate key/);
  assert.deepEqual((await db.query('select user_id from public.needs')).rows, [{ user_id: bano }]);
});

test('at most 30 requests a day', async () => {
  const ask = (n) => as(bano, `insert into public.requests (item_id, note) values ($1, 'please')`, [uuid(n)]);
  for (let n = 1; n <= 30; n++) await ask(n);
  await assert.rejects(ask(31), /too_many_today/);
  await db.query(`update public.requests set created_at = now() - interval '25 hours'`);
  await ask(31); // a day later
});

test('at most 50 new conversations a day, and old ones always open', async () => {
  await db.query(`insert into public.needs (id, user_id, title, category, area, lat, lng, created_at)
    select ('22222222-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, $1, 'Need ' || g, 'other', 'Daska', 32, 74, now() - interval '3 days' from generate_series(1, 51) g`, [amna]);
  const offer = async (n) => (await as(danish, 'select public.offer_need($1) as c', [`22222222-0000-0000-0000-${String(n).padStart(12, '0')}`]))[0].c;
  const first = await offer(1);
  for (let n = 2; n <= 50; n++) await offer(n);
  await assert.rejects(offer(51), /too_many_today/);
  assert.equal(await offer(1), first);
});

test('a suspended person cannot open conversations', async () => {
  await db.query('insert into public.suspensions (id) values ($1)', [bano]);
  await assert.rejects(as(bano, 'select public.offer_need($1)', ['22222222-0000-0000-0000-000000000051']), /not_allowed/);
  await db.query('delete from public.suspensions');
});

test('at most 20 reports and 120 photos a day', async () => {
  for (let n = 1; n <= 20; n++) await as(danish, `select public.report('item', $1, 'fake')`, [uuid(n)]);
  await assert.rejects(as(danish, `select public.report('item', $1, 'fake')`, [uuid(21)]), /too_many_today/);
  const photo = () => as(bano, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${bano}/${Math.random()}.jpg`]);
  await db.query(`insert into storage.objects (bucket_id, name) select 'photos', $1 || g from generate_series(1, 119) g`, [`${bano}/`]);
  await photo();
  await assert.rejects(photo(), /row-level security/);
  await as(danish, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${danish}/a.jpg`]); // others are not affected
});

test('the backup brings back lost rows, changes nothing else, and members cannot reach it', async () => {
  const [{ chat_id }] = (await db.query(`insert into public.messages (chat_id, sender, body) select id, giver, 'Salam' from public.chats limit 1 returning chat_id`)).rows;
  await db.query('select backup.take()');
  await db.query('select backup.take()'); // twice in a day keeps one copy
  const count = async (t) => (await db.query(`select count(*)::int as n from public.${t}`)).rows[0].n;
  const tables = ['items', 'requests', 'needs', 'chats', 'messages'];
  const had = {};
  for (const t of tables) had[t] = await count(t);
  await db.query(`update public.items set title = 'Changed later' where id = $1`, [uuid(60)]);
  await db.query('delete from public.items where id <> $1', [uuid(60)]);
  await db.query('delete from public.chats where id = $1', [chat_id]);
  assert.equal(await count('items'), 1);
  for (const t of tables) await db.query('select backup.put_back(current_date, $1)', [t]);
  for (const t of tables) assert.equal(await count(t), had[t], t);
  assert.equal((await db.query('select title from public.items where id = $1', [uuid(60)])).rows[0].title, 'Changed later');
  await db.query(`insert into backup.copies values (current_date - 7, 'items', '[]'), (current_date - 6, 'items', '[]')`);
  await db.query('select backup.take()');
  assert.equal((await db.query('select count(distinct day)::int as n from backup.copies')).rows[0].n, 2); // a week, then gone
  for (const who of [amna, null]) {
    await assert.rejects(as(who, 'select * from backup.copies'), /permission denied/);
    await assert.rejects(as(who, 'select backup.take()'), /permission denied/);
    await assert.rejects(as(who, `select backup.put_back(current_date, 'items')`), /permission denied/);
  }
});

test('the backup does not bring back someone who deleted their account', async () => {
  await db.query('select backup.take()');
  await as(amna, 'select public.delete_account()');
  assert.equal((await db.query(`select backup.put_back(current_date, 'profiles') as n`)).rows[0].n, 0);
  assert.equal((await db.query(`select backup.put_back(current_date, 'items') as n`)).rows[0].n, 0);
});
