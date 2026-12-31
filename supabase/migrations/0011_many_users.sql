-- Ready for a lakh (100,000) people and for the whole world. Who may see what stays exactly the same, but the rules about
-- the person asking are now worked out once for each list, not again for every post in it.
begin;

-- Helpers for the rules. The API shows only the schema `public`, so nobody can call these from outside. ----------

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

/* People whose posts I do not see: blocked by me, who blocked me, or suspended. */
create function private.hidden_people() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select blocked from public.blocks where blocker = auth.uid()
  union all select blocker from public.blocks where blocked = auth.uid()
  union all select id from public.suspensions;
$$;
create function private.my_audiences() returns text[]
language sql stable security definer set search_path = '' as $$
  select array['both'] || coalesce((select array[gender] from public.private_details where id = auth.uid()), '{}');
$$;
revoke execute on all functions in schema private from public;
grant execute on function private.hidden_people(), private.my_audiences() to authenticated;
create index if not exists blocks_blocked on public.blocks (blocked);

drop policy "read items" on public.items;
create policy "read items" on public.items for select using (
  owner = (select auth.uid())
  or (status <> 'hidden' and audience = any ((select private.my_audiences())::text[]) and owner not in (select private.hidden_people())));
drop policy "suspended: no browsing" on public.items;
create policy "suspended: no browsing" on public.items as restrictive for select to authenticated
  using (owner = (select auth.uid()) or not (select public.is_suspended(auth.uid())));

drop policy "read needs" on public.needs;
create policy "read needs" on public.needs for select using (
  user_id = (select auth.uid()) or (status <> 'hidden' and user_id not in (select private.hidden_people())));
drop policy "suspended: no needs" on public.needs;
create policy "suspended: no needs" on public.needs as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or not (select public.is_suspended(auth.uid())));

-- Lists --------------------------------------------------------------------------

-- Without a setting of its own the database can work this sum out in place, many times faster. It only uses built-in functions.
create or replace function public.distance_km(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable parallel safe as $$
  select 12742 * pg_catalog.asin(pg_catalog.sqrt(least(1,
    pg_catalog.power(pg_catalog.sin(pg_catalog.radians(lat2 - lat1) / 2), 2)
    + pg_catalog.cos(pg_catalog.radians(lat1)) * pg_catalog.cos(pg_catalog.radians(lat2)) * pg_catalog.power(pg_catalog.sin(pg_catalog.radians(lng2 - lng1) / 2), 2))));
$$;

drop index public.items_open_district;
create index items_open_district on public.items (district, created_at desc, id) where status in ('available', 'reserved');
create index needs_open_district on public.needs (district, created_at desc, id) where status = 'open';
create index messages_sender on public.messages (sender, created_at);

create or replace function public.nearby_items(
  my_lat float8, my_lng float8, radius_km float8, cat text default null, q text default null, by_distance boolean default false,
  in_district text default null, in_tehsil text default null, skip int default 0, take int default 100
) returns table (id uuid, owner uuid, owner_name text, title text, description text, category text, condition text,
  photos text[], area text, status text, created_at timestamptz, distance_km float8, district text, tehsil text)
language plpgsql stable set search_path = '' set plan_cache_mode = 'force_custom_plan' as $$
#variable_conflict use_column
declare
  first int := greatest(skip, 0);
  many int := least(greatest(take, 1), 100);
  enough int := case when by_distance then null else first + many end; -- no part needs more rows than this
  km float8 := least(greatest(radius_km, 0), 500);
  up float8 := km / 110.0;
  side float8 := km / (110.0 * greatest(cos(radians(my_lat)), 0.01)); -- degrees east and west are narrower away from the equator
  west float8 := my_lng - side;
  east float8 := my_lng + side;
begin
  if west < -180 or east > 180 then west := -180; east := 180; end if; -- across the date line: go by distance alone
  return query
    select x.id, x.owner, p.name, x.title, x.description, x.category, x.condition, x.photos, x.area, x.status, x.created_at,
      public.distance_km(my_lat, my_lng, x.lat, x.lng), x.district, x.tehsil
    from (
      (select i.* from public.items i
        where in_district is not null and i.status in ('available', 'reserved') and i.district = in_district
          and (in_tehsil is null or i.tehsil = in_tehsil) and (cat is null or i.category = cat)
          and (nearby_items.q is null or position(lower(nearby_items.q) in lower(i.title || ' ' || i.description)) > 0)
        order by i.created_at desc, i.id limit enough)
      union all
      (select i.* from public.items i
        where (in_district is null or i.district is null) and i.status in ('available', 'reserved')
          and i.lat between my_lat - up and my_lat + up and i.lng between west and east
          and public.distance_km(my_lat, my_lng, i.lat, i.lng) <= km and (cat is null or i.category = cat)
          and (nearby_items.q is null or position(lower(nearby_items.q) in lower(i.title || ' ' || i.description)) > 0)
        order by i.created_at desc, i.id limit enough)
    ) x
    join public.profiles p on p.id = x.owner
    order by case when by_distance then public.distance_km(my_lat, my_lng, x.lat, x.lng) end, x.created_at desc, x.id
    limit many offset first;
end $$;

create or replace function public.nearby_needs(my_lat float8, my_lng float8, radius_km float8, cat text default null,
  in_district text default null, in_tehsil text default null, skip int default 0, take int default 100)
returns table (id uuid, user_id uuid, user_name text, title text, description text, category text, area text,
  created_at timestamptz, distance_km float8, district text, tehsil text)
language plpgsql stable set search_path = '' set plan_cache_mode = 'force_custom_plan' as $$
#variable_conflict use_column
declare
  first int := greatest(skip, 0);
  many int := least(greatest(take, 1), 100);
  km float8 := least(greatest(radius_km, 0), 500);
  up float8 := km / 110.0;
  side float8 := km / (110.0 * greatest(cos(radians(my_lat)), 0.01));
  west float8 := my_lng - side;
  east float8 := my_lng + side;
begin
  if west < -180 or east > 180 then west := -180; east := 180; end if;
  return query
    select x.id, x.user_id, p.name, x.title, x.description, x.category, x.area, x.created_at,
      public.distance_km(my_lat, my_lng, x.lat, x.lng), x.district, x.tehsil
    from (
      (select n.* from public.needs n
        where in_district is not null and n.status = 'open' and n.district = in_district
          and (in_tehsil is null or n.tehsil = in_tehsil) and (cat is null or n.category = cat)
        order by n.created_at desc, n.id limit first + many)
      union all
      (select n.* from public.needs n
        where (in_district is null or n.district is null) and n.status = 'open'
          and n.lat between my_lat - up and my_lat + up and n.lng between west and east
          and public.distance_km(my_lat, my_lng, n.lat, n.lng) <= km and (cat is null or n.category = cat)
        order by n.created_at desc, n.id limit first + many)
    ) x
    join public.profiles p on p.id = x.user_id
    order by x.created_at desc, x.id
    limit many offset first;
end $$;

-- Daily limits on files: look only at the person's own files, not at everybody's ----------------------------------

create or replace function public.may_add_photo() returns boolean
language plpgsql stable security definer set search_path = '' set plan_cache_mode = 'force_custom_plan' as $$
declare mine text := auth.uid()::text || '/%';
begin
  return (select count(*) < 120 from storage.objects o
    where o.bucket_id = 'photos' and o.name like mine and o.created_at > now() - interval '1 day');
end $$;

create or replace function public.may_send_file(path text) returns boolean
language plpgsql stable security definer set search_path = '' set plan_cache_mode = 'force_custom_plan' as $$
declare
  me text := auth.uid()::text;
  c record;
  mine text;
  sent int := 0;
begin
  if (storage.foldername(path))[2] is distinct from me or not exists (select 1 from public.chats x
    where x.id::text = (storage.foldername(path))[1] and auth.uid() in (x.giver, x.taker)
      and not public.is_blocked(case when x.giver = auth.uid() then x.taker else x.giver end)) then return false; end if;
  for c in select x.id from public.chats x where x.giver = auth.uid() or x.taker = auth.uid() loop
    mine := c.id::text || '/' || me || '/%';
    sent := sent + (select count(*) from storage.objects o where o.bucket_id = 'chat' and o.name like mine and o.created_at > now() - interval '1 day');
    if sent >= 50 then return false; end if;
  end loop;
  return true;
end $$;

-- Security -----------------------------------------------------------------------

-- Phone numbers of every country are refused in posts, not only Pakistani ones.
create or replace function public.prepare_post() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  content text := new.title || ' ' || new.description || ' ' || new.area;
  author uuid;
  recent int;
begin
  perform public.assert_clean(content);
  if content ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or content ~ '(\+?92|0)[ -]?3[0-9]{2}[ -]?[0-9]{3}[ -]?[0-9]{4}'
     or content ~ '(\+|\m00)[ ]?[0-9]([ ().-]{0,2}[0-9]){7,}' then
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

-- Three false reports cannot lock out the master account.
create or replace function public.report(kind text, target uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare person uuid;
begin
  if auth.uid() is null or public.is_suspended(auth.uid()) then raise exception 'not_allowed'; end if;
  person := case kind
    when 'user' then (select p.id from public.profiles p where p.id = target)
    when 'item' then (select i.owner from public.items i where i.id = target)
    when 'need' then (select n.user_id from public.needs n where n.id = target) end;
  if person is null or person = auth.uid() then raise exception 'not_allowed'; end if;
  insert into public.reports (reporter, target_type, target_id, reason, about) values (auth.uid(), kind, target, why, person)
    on conflict (reporter, target_type, target_id) do nothing;
  if (select count(*) from public.reports where target_type = kind and target_id = target and not resolved) >= 3 then
    if kind = 'item' then update public.items set status = 'hidden' where id = target; end if;
    if kind = 'need' then update public.needs set status = 'hidden' where id = target; end if;
  end if;
  if (select count(distinct reporter) from public.reports where about = person and not resolved) >= 3
    and not exists (select 1 from public.admins a where a.id = person) then
    insert into public.suspensions (id) values (person) on conflict do nothing;
  end if;
end $$;

-- Backup: in small parts, so that a big table does not use up the server's memory ---------------------------------
-- The free plan stops saving anything at 500 MB, so copies make room as the database grows: 7 nights at first, 2 from
-- 200 MB, none from 400 MB. By then use a paid plan, which keeps daily backups outside the database by itself.

alter table backup.copies add column part int not null default 0;
alter table backup.copies drop constraint copies_pkey;
alter table backup.copies add primary key (day, tbl, part);

create or replace function backup.take() returns void
language plpgsql set search_path = '' set enable_hashagg = off as $$
declare
  t text;
  own bigint := pg_catalog.pg_database_size(pg_catalog.current_database()) - pg_catalog.pg_total_relation_size('backup.copies');
  nights int := case when own < 200e6 then 7 when own < 400e6 then 2 else 0 end;
begin
  delete from backup.copies where day <= current_date - nights or day = current_date;
  if nights = 0 then
    raise warning 'The database is too big for its own backup. Use the daily backups of a paid plan.';
    return;
  end if;
  foreach t in array array['profiles','private_details','items','requests','needs','chats','messages','blocks','reports','suspensions','banned_words'] loop
    execute format('insert into backup.copies (day, tbl, part, rows)
      select current_date, %L, s.part, jsonb_agg(s.one) from (select to_jsonb(x) as one, ((row_number() over ()) - 1) / 1000 as part from public.%I x) s group by s.part', t, t);
  end loop;
end $$;
revoke execute on function backup.take() from public;

commit;
notify pgrst, 'reload schema';
