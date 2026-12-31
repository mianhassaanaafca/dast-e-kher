-- Daily limits, lists in pages, saving once even when the app has to try again, and a daily backup.
begin;

-- Limits -------------------------------------------------------------------------
-- Posts (20 a day), messages (30 a minute) and chat files (50 a day) already had one.

create or replace function public.check_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_clean(new.note);
  if (select count(*) from public.requests where user_id = new.user_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_many_today';
  end if;
  return new;
end $$;

-- Every new conversation passes here, whichever function opens it. Opening one that exists is never limited.
create function public.check_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if; -- the server itself, restoring a backup
  if public.is_suspended(auth.uid()) then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.chats c where (c.item_id = new.item_id and c.taker = new.taker) or (c.need_id = new.need_id and c.giver = new.giver)) then
    return new;
  end if;
  if (select count(*) from public.chats where giver = auth.uid() and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too_many_today';
  end if;
  return new;
end $$;
create trigger chats_check before insert on public.chats for each row execute function public.check_chat();

create function public.check_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (select count(*) from public.reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_today';
  end if;
  return new;
end $$;
create trigger reports_check before insert on public.reports for each row execute function public.check_report();

-- 20 posts of 4 photos, and room for tries that failed.
create function public.may_add_photo() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 120 from storage.objects o
  where o.bucket_id = 'photos' and (storage.foldername(o.name))[1] = auth.uid()::text and o.created_at > now() - interval '1 day';
$$;
create policy "photos: daily limit" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'photos' or public.may_add_photo());

revoke execute on function public.check_chat(), public.check_report(), public.may_add_photo() from public, anon, authenticated;
grant execute on function public.may_add_photo() to authenticated;

-- The app chooses the id, so trying again after a lost answer cannot post or send the same thing twice.
grant insert (id) on public.items, public.needs, public.messages to authenticated;

-- Pages --------------------------------------------------------------------------
-- Apps installed before this do not send skip and take, and get the newest 100 as before.

drop function public.nearby_items(float8, float8, float8, text, text, boolean, text, text);
create function public.nearby_items(
  my_lat float8, my_lng float8, radius_km float8, cat text default null, q text default null, by_distance boolean default false,
  in_district text default null, in_tehsil text default null, skip int default 0, take int default 100
) returns table (id uuid, owner uuid, owner_name text, title text, description text, category text, condition text,
  photos text[], area text, status text, created_at timestamptz, distance_km float8, district text, tehsil text)
language sql stable set search_path = '' as $$
  select i.id, i.owner, p.name, i.title, i.description, i.category, i.condition, i.photos, i.area, i.status, i.created_at, d.km, i.district, i.tehsil
  from public.items i
  join public.profiles p on p.id = i.owner
  cross join lateral (select public.distance_km(my_lat, my_lng, i.lat, i.lng) as km) d
  where i.status in ('available', 'reserved')
    and (case when in_district is not null and i.district is not null
      then i.district = in_district and (in_tehsil is null or i.tehsil = in_tehsil)
      else i.lat between my_lat - radius_km / 110.0 and my_lat + radius_km / 110.0 and d.km <= radius_km end)
    and (cat is null or i.category = cat)
    and (q is null or position(lower(q) in lower(i.title || ' ' || i.description)) > 0)
  order by case when by_distance then d.km end, i.created_at desc, i.id
  limit least(greatest(take, 1), 100) offset greatest(skip, 0);
$$;

drop function public.nearby_needs(float8, float8, float8, text, text, text);
create function public.nearby_needs(my_lat float8, my_lng float8, radius_km float8, cat text default null,
  in_district text default null, in_tehsil text default null, skip int default 0, take int default 100)
returns table (id uuid, user_id uuid, user_name text, title text, description text, category text, area text,
  created_at timestamptz, distance_km float8, district text, tehsil text)
language sql stable set search_path = '' as $$
  select n.id, n.user_id, p.name, n.title, n.description, n.category, n.area, n.created_at, d.km, n.district, n.tehsil
  from public.needs n
  join public.profiles p on p.id = n.user_id
  cross join lateral (select public.distance_km(my_lat, my_lng, n.lat, n.lng) as km) d
  where n.status = 'open'
    and (case when in_district is not null and n.district is not null
      then n.district = in_district and (in_tehsil is null or n.tehsil = in_tehsil)
      else n.lat between my_lat - radius_km / 110.0 and my_lat + radius_km / 110.0 and d.km <= radius_km end)
    and (cat is null or n.category = cat)
  order by n.created_at desc, n.id
  limit least(greatest(take, 1), 100) offset greatest(skip, 0);
$$;
revoke execute on function public.nearby_items(float8, float8, float8, text, text, boolean, text, text, int, int),
  public.nearby_needs(float8, float8, float8, text, text, text, int, int) from public, anon;
grant execute on function public.nearby_items(float8, float8, float8, text, text, boolean, text, text, int, int),
  public.nearby_needs(float8, float8, float8, text, text, text, int, int) to authenticated;

-- Backup -------------------------------------------------------------------------
-- A copy of every table each night, kept for 7 days. It undoes mistakes. It sits in the same database, so it does not
-- help if the whole Supabase project is lost, and it holds no photos and no logins.
-- To bring back rows that are missing, in the SQL editor: select backup.put_back('2027-01-31', 'items');

create schema backup;
revoke all on schema backup from public;
create table backup.copies (day date, tbl text, rows jsonb not null, primary key (day, tbl));
alter table backup.copies enable row level security;

create function backup.take() returns void
language plpgsql set search_path = '' as $$
declare t text;
begin
  foreach t in array array['profiles','private_details','items','requests','needs','chats','messages','blocks','reports','suspensions','banned_words'] loop
    execute format('insert into backup.copies select current_date, %L, coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x
      on conflict (day, tbl) do update set rows = excluded.rows', t, t);
  end loop;
  delete from backup.copies where day <= current_date - 7;
end $$;

-- Adds only what is missing and never changes what is there. Rows of people who have deleted their account are left out.
create function backup.put_back(from_day date, from_table text) returns int
language plpgsql set search_path = '' as $$
declare r jsonb; n int; added int := 0;
begin
  for r in select jsonb_array_elements(rows) from backup.copies where day = from_day and tbl = from_table loop
    begin
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1) on conflict do nothing', from_table, from_table) using r;
      get diagnostics n = row_count;
      added := added + n;
    exception when foreign_key_violation then null;
    end;
  end loop;
  return added;
end $$;
revoke all on all tables in schema backup from public;
revoke execute on all functions in schema backup from public;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('nightly-backup', '41 20 * * *', 'select backup.take()'); -- 1:41 at night in Pakistan
  end if;
end $$;
commit;
notify pgrst, 'reload schema';
