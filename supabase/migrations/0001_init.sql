-- Dast-e-kher backend. Run once in a new Supabase project (SQL Editor or `supabase db push`).
-- Reads are limited by row level security. State changes that involve two people go
-- through the functions below, so a client can never set them directly.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null check (category in ('clothes','books','furniture','electronics','kitchen','kids','sports','plants','building','food','pets','other')),
  condition text not null check (condition in ('new','good','used','repair')),
  photos text[] not null check (cardinality(photos) between 1 and 4),
  area text not null check (char_length(btrim(area)) between 2 and 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'available' check (status in ('available','reserved','given','hidden')),
  created_at timestamptz not null default now()
);
create index items_open_place on public.items (lat, lng) where status = 'available';
create index items_owner on public.items (owner);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  note text not null check (char_length(btrim(note)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending','chosen','declined')),
  created_at timestamptz not null default now(),
  unique (item_id, user_id)
);
create index requests_user on public.requests (user_id);

create table public.needs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  category text not null check (category in ('clothes','books','furniture','electronics','kitchen','kids','sports','plants','building','food','pets','other')),
  area text not null check (char_length(btrim(area)) between 2 and 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'open' check (status in ('open','hidden')),
  created_at timestamptz not null default now()
);
create index needs_open_place on public.needs (lat, lng) where status = 'open';
create index needs_user on public.needs (user_id);

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.items (id) on delete set null,
  need_id uuid references public.needs (id) on delete set null,
  title text not null,
  giver uuid not null references public.profiles (id) on delete cascade,
  taker uuid not null references public.profiles (id) on delete cascade,
  giver_read timestamptz not null default now(),
  taker_read timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (item_id, taker),
  unique (need_id, giver)
);
create index chats_giver on public.chats (giver);
create index chats_taker on public.chats (taker);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index messages_chat on public.messages (chat_id, created_at);

create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked on public.blocks (blocked);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('item','need','user')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 2 and 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (reporter, target_type, target_id)
);

-- Words that stop a post or message. Add to this list from the Supabase table editor.
create table public.banned_words (word text primary key);
insert into public.banned_words values
  ('porn'),('nudes'),('escort'),('cocaine'),('heroin'),('hashish'),('pistol'),('ammunition'),('fuck'),('kidney for sale');

-- Helpers ------------------------------------------------------------------

create function public.is_blocked(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker = auth.uid() and blocked = other) or (blocker = other and blocked = auth.uid())
  );
$$;

create function public.distance_km(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable set search_path = '' as $$
  select 12742 * asin(sqrt(least(1,
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))));
$$;

create function public.assert_clean(content text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.banned_words w where position(lower(w.word) in lower(content)) > 0) then
    raise exception 'banned_words';
  end if;
end $$;

-- Every post: check the words, refuse phone numbers and emails, cap posts per day,
-- and round the position to about 1 km so nobody's home is ever stored.
create function public.prepare_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  content text := new.title || ' ' || new.description || ' ' || new.area;
  author uuid;
  recent int;
begin
  perform public.assert_clean(content);
  if content ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or content ~ '(\+?92|0)[ -]?3[0-9]{2}[ -]?[0-9]{3}[ -]?[0-9]{4}' then
    raise exception 'contact_details';
  end if;
  new.lat := round(new.lat::numeric, 2);
  new.lng := round(new.lng::numeric, 2);
  if tg_table_name = 'items' then
    author := new.owner;
    if exists (select 1 from unnest(new.photos) p where p not like author::text || '/%') then
      raise exception 'bad_photo';
    end if;
    select count(*) into recent from public.items where owner = author and created_at > now() - interval '1 day';
  else
    author := new.user_id;
    select count(*) into recent from public.needs where user_id = author and created_at > now() - interval '1 day';
  end if;
  if recent >= 20 then raise exception 'too_many_posts'; end if;
  return new;
end $$;
create trigger items_prepare before insert on public.items for each row execute function public.prepare_post();
create trigger needs_prepare before insert on public.needs for each row execute function public.prepare_post();

create function public.check_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_clean(new.body);
  if (select count(*) from public.messages where sender = new.sender and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too_many_messages';
  end if;
  return new;
end $$;
create trigger messages_check before insert on public.messages for each row execute function public.check_message();

create function public.check_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.assert_clean(new.note); return new; end $$;
create trigger requests_check before insert on public.requests for each row execute function public.check_note();

create function public.check_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.assert_clean(new.name); return new; end $$;
create trigger profiles_check before update on public.profiles for each row execute function public.check_name();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Google shares the person's name. Email and phone are never copied here.
  insert into public.profiles (id, name) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 40));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Row level security --------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.requests enable row level security;
alter table public.needs enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.banned_words enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.items, public.needs to anon, authenticated;
grant select on public.requests, public.chats, public.messages, public.blocks to authenticated;
grant update (name) on public.profiles to authenticated;
grant insert (title, description, category, condition, photos, area, lat, lng) on public.items to authenticated;
grant insert (title, description, category, area, lat, lng) on public.needs to authenticated;
grant insert (item_id, note) on public.requests to authenticated;
grant insert (chat_id, body) on public.messages to authenticated;
grant insert (blocked) on public.blocks to authenticated;
grant delete on public.items, public.needs, public.blocks to authenticated;

create policy "read names" on public.profiles for select using (true);
create policy "edit own name" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read items" on public.items for select using (owner = auth.uid() or (status <> 'hidden' and not public.is_blocked(owner)));
create policy "add items" on public.items for insert to authenticated with check (owner = auth.uid());
create policy "delete own items" on public.items for delete to authenticated using (owner = auth.uid());

create policy "read needs" on public.needs for select using (user_id = auth.uid() or (status <> 'hidden' and not public.is_blocked(user_id)));
create policy "add needs" on public.needs for insert to authenticated with check (user_id = auth.uid());
create policy "delete own needs" on public.needs for delete to authenticated using (user_id = auth.uid());

create policy "read own or received requests" on public.requests for select to authenticated using (
  user_id = auth.uid()
  or (not public.is_blocked(user_id) and exists (select 1 from public.items i where i.id = item_id and i.owner = auth.uid())));
create policy "ask for an open item" on public.requests for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from public.items i where i.id = item_id and i.status = 'available' and i.owner <> auth.uid()));

create policy "read own chats" on public.chats for select to authenticated using (auth.uid() in (giver, taker));
create policy "read own messages" on public.messages for select to authenticated using (
  exists (select 1 from public.chats c where c.id = chat_id));
create policy "send in own chats" on public.messages for insert to authenticated with check (
  sender = auth.uid()
  and exists (select 1 from public.chats c where c.id = chat_id
    and not public.is_blocked(case when c.giver = auth.uid() then c.taker else c.giver end)));

create policy "read own blocks" on public.blocks for select to authenticated using (blocker = auth.uid());
create policy "add own blocks" on public.blocks for insert to authenticated with check (blocker = auth.uid());
create policy "remove own blocks" on public.blocks for delete to authenticated using (blocker = auth.uid());

-- What the app calls --------------------------------------------------------

create function public.nearby_items(
  my_lat float8, my_lng float8, radius_km float8, cat text default null, q text default null, by_distance boolean default false
) returns table (id uuid, owner uuid, owner_name text, title text, description text, category text, condition text,
  photos text[], area text, status text, created_at timestamptz, distance_km float8)
language sql stable set search_path = '' as $$
  select i.id, i.owner, p.name, i.title, i.description, i.category, i.condition, i.photos, i.area, i.status, i.created_at, d.km
  from public.items i
  join public.profiles p on p.id = i.owner
  cross join lateral (select public.distance_km(my_lat, my_lng, i.lat, i.lng) as km) d
  where i.status = 'available'
    and i.lat between my_lat - radius_km / 110.0 and my_lat + radius_km / 110.0
    and d.km <= radius_km
    and (cat is null or i.category = cat)
    and (q is null or position(lower(q) in lower(i.title || ' ' || i.description)) > 0)
  order by case when by_distance then d.km end, i.created_at desc
  limit 100;
$$;

create function public.nearby_needs(my_lat float8, my_lng float8, radius_km float8, cat text default null)
returns table (id uuid, user_id uuid, user_name text, title text, description text, category text, area text,
  created_at timestamptz, distance_km float8)
language sql stable set search_path = '' as $$
  select n.id, n.user_id, p.name, n.title, n.description, n.category, n.area, n.created_at, d.km
  from public.needs n
  join public.profiles p on p.id = n.user_id
  cross join lateral (select public.distance_km(my_lat, my_lng, n.lat, n.lng) as km) d
  where n.status = 'open'
    and n.lat between my_lat - radius_km / 110.0 and my_lat + radius_km / 110.0
    and d.km <= radius_km
    and (cat is null or n.category = cat)
  order by n.created_at desc
  limit 100;
$$;

create function public.choose_request(req uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.requests; i public.items; chat uuid;
begin
  select * into r from public.requests where id = req;
  select * into i from public.items where id = r.item_id for update;
  if i.id is null or i.owner is distinct from auth.uid() then raise exception 'not_allowed'; end if;
  if i.status <> 'available' then raise exception 'not_available'; end if;
  if public.is_blocked(r.user_id) then raise exception 'not_allowed'; end if;
  update public.requests set status = 'chosen' where id = req;
  update public.items set status = 'reserved' where id = i.id;
  insert into public.chats (item_id, title, giver, taker) values (i.id, i.title, i.owner, r.user_id)
    on conflict (item_id, taker) do update set title = excluded.title returning id into chat;
  return chat;
end $$;

create function public.reopen_item(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.items set status = 'available' where id = item and owner = auth.uid() and status = 'reserved';
  if not found then raise exception 'not_allowed'; end if;
  update public.requests set status = 'declined' where item_id = item and status = 'chosen';
end $$;

create function public.mark_given(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.items set status = 'given' where id = item and owner = auth.uid() and status in ('available', 'reserved');
  if not found then raise exception 'not_allowed'; end if;
  update public.requests set status = 'declined' where item_id = item and status = 'pending';
end $$;

create function public.offer_need(need uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare n public.needs; chat uuid;
begin
  select * into n from public.needs where id = need and status = 'open';
  if auth.uid() is null or n.id is null or n.user_id = auth.uid() or public.is_blocked(n.user_id) then
    raise exception 'not_allowed';
  end if;
  insert into public.chats (need_id, title, giver, taker) values (n.id, n.title, auth.uid(), n.user_id)
    on conflict (need_id, giver) do update set title = excluded.title returning id into chat;
  return chat;
end $$;

create function public.my_chats() returns table (id uuid, item_id uuid, title text, other uuid, other_name text,
  last_body text, last_at timestamptz, unread boolean)
language sql stable set search_path = '' as $$
  select c.id, c.item_id, c.title, o.id, o.name, m.body, coalesce(m.created_at, c.created_at),
    coalesce(m.sender <> auth.uid() and m.created_at > case when c.giver = auth.uid() then c.giver_read else c.taker_read end, false)
  from public.chats c
  join public.profiles o on o.id = case when c.giver = auth.uid() then c.taker else c.giver end
  left join lateral (select * from public.messages x where x.chat_id = c.id order by x.created_at desc limit 1) m on true
  where auth.uid() in (c.giver, c.taker) and not public.is_blocked(o.id)
  order by 7 desc;
$$;

create function public.mark_read(chat uuid) returns void
language sql security definer set search_path = '' as $$
  update public.chats set
    giver_read = case when giver = auth.uid() then now() else giver_read end,
    taker_read = case when taker = auth.uid() then now() else taker_read end
  where id = chat and auth.uid() in (giver, taker);
$$;

-- Three different people reporting a post hides it until you review it.
create function public.report(kind text, target uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  insert into public.reports (reporter, target_type, target_id, reason) values (auth.uid(), kind, target, why)
    on conflict (reporter, target_type, target_id) do nothing;
  if (select count(*) from public.reports where target_type = kind and target_id = target and not resolved) >= 3 then
    if kind = 'item' then update public.items set status = 'hidden' where id = target; end if;
    if kind = 'need' then update public.needs set status = 'hidden' where id = target; end if;
  end if;
end $$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_blocked(uuid), public.distance_km(float8, float8, float8, float8),
  public.nearby_items(float8, float8, float8, text, text, boolean), public.nearby_needs(float8, float8, float8, text)
  to anon, authenticated;
grant execute on function public.choose_request(uuid), public.reopen_item(uuid), public.mark_given(uuid),
  public.offer_need(uuid), public.my_chats(), public.mark_read(uuid), public.report(text, uuid, text), public.delete_account()
  to authenticated;

-- Photos --------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 3145728, array['image/jpeg']);
create policy "see own photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "add own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Live chat
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
