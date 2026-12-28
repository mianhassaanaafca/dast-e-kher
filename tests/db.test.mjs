// Runs the real migration in an in-process Postgres and checks the rules that keep people safe.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const [ali, sara, omar, zoya] = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
let item, reqSara, reqOmar, early, chat;

// Run one statement as a signed-in user (or as a visitor when uid is null).
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const addItem = (uid, title = 'Pedestal fan', lat = 33.72148, lng = 73.05627) =>
  as(uid, `insert into public.items (title, category, condition, photos, area, lat, lng)
    values ($1, 'electronics', 'good', array[$2], 'F-7', $3, $4) returning *`, [title, `${uid}/a.jpg`, lat, lng]).then((r) => r[0]);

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
  for (const file of ['0001_init', '0002_members_only', '0003_chat_before_choosing', '0004_chat_media', '0005_delete_old_chat_files', '0006_closing_places_views_details']) await db.exec(readFileSync(new URL(`../supabase/migrations/${file}.sql`, import.meta.url), 'utf8'));
  for (const id of [ali, sara, omar, zoya]) await db.query('insert into auth.users (id) values ($1)', [id]);
  item = await addItem(ali);
});

test('exact position is never stored', () => {
  assert.equal(item.lat, 33.72);
  assert.equal(item.lng, 73.06);
});

test('members can browse nearby, and only nearby', async () => {
  const near = `select * from public.nearby_items($1, $2, $3)`;
  const isb = await as(sara, near, [33.6844, 73.0479, 10]);
  assert.equal(isb.length, 1);
  assert.ok(isb[0].distance_km > 3 && isb[0].distance_km < 5);
  assert.equal((await as(sara, near, [31.5204, 74.3587, 50])).length, 0); // Lahore
});

test('visitors see nothing without signing in', async () => {
  for (const table of ['profiles', 'items', 'needs', 'requests', 'chats', 'messages']) {
    await assert.rejects(as(null, `select * from public.${table}`), /permission denied/, table);
  }
  await assert.rejects(as(null, 'select * from public.nearby_items(33.68, 73.05, 10)'), /permission denied/);
  await assert.rejects(as(null, 'select * from public.nearby_needs(33.68, 73.05, 10)'), /permission denied/);
});

test('visitors cannot post, and nobody can set protected columns', async () => {
  await assert.rejects(addItem(null), /permission denied/);
  await assert.rejects(as(ali, `update public.items set status = 'given'`), /permission denied/);
  await assert.rejects(as(sara, `insert into public.messages (chat_id, body, sender) values (gen_random_uuid(), 'x', '${ali}')`), /permission denied/);
});

test('phone numbers, emails, banned words and other people\'s photos are refused', async () => {
  await assert.rejects(addItem(ali, 'Fan call 0300 1234567'), /contact_details/);
  await assert.rejects(addItem(ali, 'Fan a@b.com'), /contact_details/);
  await assert.rejects(addItem(ali, 'Pistol'), /banned_words/);
  await assert.rejects(as(ali, `insert into public.items (title, category, condition, photos, area, lat, lng)
    values ('Chair', 'other', 'good', array['${sara}/a.jpg'], 'F-7', 1, 1)`), /bad_photo/);
});

test('asking: once each, not your own, and private to the giver', async () => {
  const ask = `insert into public.requests (item_id, note) values ($1, 'For my mother') returning id`;
  reqSara = (await as(sara, ask, [item.id]))[0].id;
  reqOmar = (await as(omar, ask, [item.id]))[0].id;
  await assert.rejects(as(sara, ask, [item.id]), /duplicate key/);
  await assert.rejects(as(ali, ask, [item.id]), /row-level security/);
  assert.equal((await as(ali, 'select * from public.requests')).length, 2);
  assert.equal((await as(sara, 'select * from public.requests')).length, 1);
  assert.equal((await as(zoya, 'select * from public.requests')).length, 0);
});

test('the giver can chat before deciding, and nothing is promised', async () => {
  const talk = 'select public.chat_with_asker($1) as chat';
  for (const other of [sara, omar, zoya]) await assert.rejects(as(other, talk, [reqSara]), /not_allowed/);
  await assert.rejects(as(null, talk, [reqSara]), /permission denied/);
  await assert.rejects(as(ali, talk, [zoya]), /not_allowed/); // no such request
  early = (await as(ali, talk, [reqSara]))[0].chat;
  assert.equal((await as(ali, talk, [reqSara]))[0].chat, early); // tapping again reopens the same chat
  await as(ali, `insert into public.messages (chat_id, body) values ($1, 'When could you collect it?')`, [early]);
  await as(sara, `insert into public.messages (chat_id, body) values ($1, 'Tomorrow')`, [early]);
  assert.equal((await as(sara, 'select * from public.my_chats()')).length, 1);
  assert.equal((await as(omar, 'select * from public.my_chats()')).length, 0);
  assert.deepEqual((await as(ali, 'select distinct status from public.requests')).map((r) => r.status), ['pending']);
  assert.equal((await as(zoya, 'select status from public.items where id = $1', [item.id]))[0].status, 'available');
  await as(ali, 'select public.mark_read($1)', [early]);
});

test('only the giver chooses, and only one person', async () => {
  const choose = 'select public.choose_request($1) as chat';
  await assert.rejects(as(sara, choose, [reqSara]), /not_allowed/);
  chat = (await as(ali, choose, [reqSara]))[0].chat;
  assert.equal(chat, early); // choosing keeps the conversation
  await assert.rejects(as(ali, choose, [reqOmar]), /not_available/);
  await assert.rejects(as(omar, `insert into public.requests (item_id, note) values ($1, 'me too')`, [item.id]), /row-level security|duplicate/);
});

test('chat is private to the two people and tracks unread', async () => {
  const send = `insert into public.messages (chat_id, body) values ($1, 'Salam')`;
  await as(sara, send, [chat]);
  await assert.rejects(as(omar, send, [chat]), /row-level security/);
  assert.equal((await as(omar, 'select * from public.messages')).length, 0);
  assert.equal((await as(ali, 'select * from public.my_chats()'))[0].unread, true);
  await as(ali, 'select public.mark_read($1)', [chat]);
  assert.equal((await as(ali, 'select * from public.my_chats()'))[0].unread, false);
});

test('chat files: only the two people can add or open them', async () => {
  const add = `insert into storage.objects (bucket_id, name) values ('chat', $1)`;
  const seen = async (who) => (await as(who, `select * from storage.objects where bucket_id = 'chat'`)).length;
  await as(sara, add, [`${chat}/${sara}/a.jpg`]);
  await as(ali, add, [`${chat}/${ali}/b.m4a`]);
  await assert.rejects(as(omar, add, [`${chat}/${omar}/c.jpg`]), /row-level security/); // not in this chat
  await assert.rejects(as(ali, add, [`${chat}/${sara}/d.jpg`]), /row-level security/); // pretending to be Sara
  await assert.rejects(as(null, add, [`${chat}/${sara}/e.jpg`]), /row-level security/);
  assert.deepEqual([await seen(sara), await seen(ali), await seen(omar), await seen(null)], [2, 2, 0, 0]);
  await as(ali, `delete from storage.objects where bucket_id = 'chat'`); // removes only Ali's own
  assert.equal(await seen(sara), 1);
  assert.equal((await as(sara, 'select * from public.my_chat_files()')).length, 1);
  assert.equal((await as(ali, 'select * from public.my_chat_files()')).length, 0);
  assert.equal((await db.query(`select public from storage.buckets where id = 'chat'`)).rows[0].public, false);
});

test('chat messages: photo, voice and location, each with the right parts', async () => {
  const file = 'insert into public.messages (chat_id, kind, file, seconds) values ($1, $2, $3, $4)';
  await as(sara, file, [chat, 'photo', `${chat}/${sara}/a.jpg`, null]);
  await as(sara, file, [chat, 'voice', `${chat}/${sara}/v.m4a`, 12]);
  await as(sara, `insert into public.messages (chat_id, kind, lat, lng) values ($1, 'location', 33.72148, 73.05627)`, [chat]);
  assert.equal((await as(ali, 'select * from public.my_chats()'))[0].last_kind, 'location');
  assert.equal((await as(omar, 'select * from public.messages')).length, 0);
  await assert.rejects(as(sara, file, [chat, 'photo', `${chat}/${ali}/b.jpg`, null]), /bad_file/);
  await assert.rejects(as(sara, file, [chat, 'photo', null, null]), /messages_content/);
  await assert.rejects(as(sara, `insert into public.messages (chat_id, kind) values ($1, 'location')`, [chat]), /messages_content/);
  await assert.rejects(as(sara, 'insert into public.messages (chat_id) values ($1)', [chat]), /messages_content/); // empty text
});

test('only chat files older than 7 days are due for deletion, and only the server can list them', async () => {
  await db.query(`insert into storage.objects (bucket_id, name, created_at) values
    ('chat', 'x/y/8-days.jpg', now() - interval '8 days'),
    ('chat', 'x/y/6-days.jpg', now() - interval '6 days'),
    ('photos', 'y/item.jpg', now() - interval '80 days')`);
  assert.deepEqual((await db.query('select * from public.old_chat_files() f')).rows, [{ f: 'x/y/8-days.jpg' }]);
  for (const who of [ali, null]) await assert.rejects(as(who, 'select * from public.old_chat_files()'), /permission denied/);
  await db.query(`delete from storage.objects where name like 'x/y/%' or bucket_id = 'photos'`);
});

test('nobody can send more than 50 files a day', async () => {
  await db.query(`insert into storage.objects (bucket_id, name) select 'chat', $1 || g from generate_series(1, 49) g`, [`${chat}/${sara}/`]);
  await assert.rejects(as(sara, `insert into storage.objects (bucket_id, name) values ('chat', $1)`, [`${chat}/${sara}/z.jpg`]), /row-level security/);
});

test('a giver can change their mind, then finish', async () => {
  await as(ali, 'select public.reopen_item($1)', [item.id]);
  await as(ali, 'select public.choose_request($1)', [reqOmar]);
  await assert.rejects(as(omar, 'select public.mark_given($1)', [item.id]), /not_allowed/);
  await as(ali, 'select public.mark_given($1)', [item.id]);
  assert.equal((await as(zoya, 'select * from public.nearby_items(33.7, 73.05, 10)')).length, 0);
});

test('needs: someone else can offer, the asker cannot', async () => {
  const n = (await as(zoya, `insert into public.needs (title, category, area, lat, lng)
    values ('Study table', 'furniture', 'G-9', 33.69, 73.03) returning id`))[0];
  assert.equal((await as(ali, 'select * from public.nearby_needs(33.7, 73.05, 10)')).length, 1);
  await assert.rejects(as(zoya, 'select public.offer_need($1)', [n.id]), /not_allowed/);
  const first = await as(ali, 'select public.offer_need($1) as c', [n.id]);
  assert.deepEqual(await as(ali, 'select public.offer_need($1) as c', [n.id]), first);
});

test('blocking hides posts and stops messages both ways', async () => {
  await addItem(ali, 'Rice cooker');
  await as(sara, `insert into public.blocks (blocked) values ($1)`, [ali]);
  assert.equal((await as(sara, 'select * from public.nearby_items(33.7, 73.05, 10)')).length, 0);
  await assert.rejects(as(ali, `insert into public.messages (chat_id, body) values ($1, 'hi')`, [chat]), /row-level security/);
  await assert.rejects(as(ali, 'select public.chat_with_asker($1)', [reqSara]), /not_allowed/);
  await assert.rejects(as(ali, `insert into storage.objects (bucket_id, name) values ('chat', $1)`, [`${chat}/${ali}/x.jpg`]), /row-level security/);
});

test('three reports hide a post, one person cannot do it alone', async () => {
  const bad = await addItem(ali, 'Suspicious thing');
  const count = async () => (await as(zoya, 'select * from public.items where id = $1', [bad.id])).length;
  for (let i = 0; i < 3; i++) await as(sara, `select public.report('item', $1, 'scam')`, [bad.id]);
  assert.equal(await count(), 1);
  await as(omar, `select public.report('item', $1, 'scam')`, [bad.id]);
  await as(zoya, `select public.report('item', $1, 'scam')`, [bad.id]);
  assert.equal(await count(), 0);
  await assert.rejects(as(ali, 'select * from public.reports'), /permission denied/);
});

test('deleting an account removes everything the person made', async () => {
  await as(ali, 'select public.delete_account()');
  assert.equal((await db.query('select * from public.items')).rows.length, 0);
  assert.equal((await db.query('select * from public.chats')).rows.length, 0);
  assert.equal((await db.query('select * from auth.users')).rows.length, 3);
});

test('a Google sign-in fills in the name and never exposes email or phone', async () => {
  const id = '00000000-0000-0000-0000-000000000009';
  await db.query('insert into auth.users values ($1, $2, $3, $4)', [id, 'private@example.com', '923001234567', { full_name: 'Nadia Khan' }]);
  const [profile] = await as(sara, 'select * from public.profiles where id = $1', [id]);
  assert.deepEqual(Object.keys(profile).sort(), ['created_at', 'id', 'name']);
  assert.equal(profile.name, 'Nadia Khan');
  await assert.rejects(as(sara, 'select * from auth.users'), /permission denied/);
});
