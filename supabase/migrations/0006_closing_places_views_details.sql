-- Closing posts, removal 3 days later, districts and tehsils, view counts, private personal details,
-- posts shown only to men or only to women, and suspension after three reports.

-- The Kids category is gone. Copies of the app that still offer it save the post under Other.
update public.items set category = 'other' where category = 'kids';
update public.needs set category = 'other' where category = 'kids';

alter table public.items
  add column closed_at timestamptz,
  add column views int not null default 0,
  add column audience text not null default 'both' check (audience in ('both', 'male', 'female')),
  add column district text check (char_length(district) between 2 and 60),
  add column tehsil text check (char_length(tehsil) between 2 and 60);
alter table public.needs
  add column district text check (char_length(district) between 2 and 60),
  add column tehsil text check (char_length(tehsil) between 2 and 60);
update public.items set closed_at = now() where status = 'given';
grant insert (district, tehsil) on public.items, public.needs to authenticated;
grant insert (audience) on public.items to authenticated;

create function public.tidy_post() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.category = 'kids' then new.category := 'other'; end if;
  return new;
end $$;
create trigger items_tidy before insert on public.items for each row execute function public.tidy_post();
create trigger needs_tidy before insert on public.needs for each row execute function public.tidy_post();

-- Open -> reserved -> given (closed) ------------------------------------------

create function public.note_closing() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.closed_at := case when new.status = 'given' then coalesce(old.closed_at, now()) end;
  return new;
end $$;
create trigger items_closing before update of status on public.items for each row execute function public.note_closing();

-- Given to someone outside the app: close the post, and nobody who asked here was chosen.
create function public.close_item(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.items set status = 'given' where id = item and owner = auth.uid() and status in ('available', 'reserved');
  if not found then raise exception 'not_allowed'; end if;
  update public.requests set status = 'declined' where item_id = item and status <> 'declined';
end $$;

-- Closed posts are due for removal after 3 days. The Edge Function delete-old-chat-files removes the photos first, then the post.
create function public.old_closed_items() returns table (id uuid, photos text[])
language sql stable security definer set search_path = '' as $$
  select i.id, i.photos from public.items i
  where i.status = 'given' and i.closed_at < now() - interval '3 days'
  order by i.closed_at limit 50;
$$;
create function public.remove_closed_item(item uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.items where id = item and status = 'given' and closed_at < now() - interval '3 days';
$$;

-- Views: each person counts once, and the owner does not count ------------------

create table public.item_views (
  item_id uuid not null references public.items (id) on delete cascade,
  viewer uuid not null references public.profiles (id) on delete cascade,
  primary key (item_id, viewer)
);
create index item_views_viewer on public.item_views (viewer);
alter table public.item_views enable row level security;
revoke all on public.item_views from anon, authenticated; -- nobody can see who looked

create function public.view_item(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.items i where i.id = item and i.owner <> auth.uid()
    and i.status <> 'hidden' and not public.is_blocked(i.owner) and public.may_see(i.audience)) then return; end if;
  insert into public.item_views (item_id, viewer) values (item, auth.uid()) on conflict do nothing;
  if found then update public.items set views = views + 1 where id = item; end if;
end $$;

-- Male or female, and date of birth. Only the person can read their own. They are saved once and cannot be
-- changed in the app, so nobody can switch to see posts meant for others. To correct a mistake, edit the table here.

create table public.private_details (
  id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  gender text not null check (gender in ('male', 'female')),
  born date not null check (born > '1900-01-01')
);
alter table public.private_details enable row level security;
revoke all on public.private_details from anon, authenticated;
grant select, insert (gender, born) on public.private_details to authenticated;
create policy "read own details" on public.private_details for select to authenticated using (id = auth.uid());
create policy "add own details" on public.private_details for insert to authenticated with check (id = auth.uid());

create function public.check_age() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.born > current_date - interval '18 years' then raise exception 'under_18'; end if;
  return new;
end $$;
create trigger private_details_age before insert or update on public.private_details for each row execute function public.check_age();

-- Name and details are saved together, or not at all.
create function public.save_profile(my_name text, my_gender text, my_born date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if char_length(btrim(my_name)) < 2 then raise exception 'not_allowed'; end if;
  update public.profiles set name = btrim(my_name) where id = auth.uid();
  insert into public.private_details (gender, born) values (my_gender, my_born) on conflict do nothing;
end $$;

create function public.may_see(audience text) returns boolean
language sql stable security definer set search_path = '' as $$
  select audience = 'both' or exists (select 1 from public.private_details d where d.id = auth.uid() and d.gender = audience);
$$;
drop policy "read items" on public.items;
create policy "read items" on public.items for select using (
  owner = auth.uid() or (status <> 'hidden' and not public.is_blocked(owner) and public.may_see(audience)));

-- Suspension: three different people reporting a person, or that person's posts, suspends the account until you
-- review it. To lift it, mark the reports resolved and delete the row in suspensions. ---------------------------

create table public.suspensions (
  id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.suspensions enable row level security;
revoke all on public.suspensions from anon, authenticated;
grant select on public.suspensions to authenticated;
create policy "read own suspension" on public.suspensions for select to authenticated using (id = auth.uid());

create function public.is_suspended(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.suspensions where id = person);
$$;

-- Restrictive policies apply on top of the others: a suspended person can neither browse nor write.
create policy "suspended: no browsing" on public.items as restrictive for select to authenticated
  using (owner = auth.uid() or not (public.is_suspended(auth.uid()) or public.is_suspended(owner)));
create policy "suspended: no needs" on public.needs as restrictive for select to authenticated
  using (user_id = auth.uid() or not (public.is_suspended(auth.uid()) or public.is_suspended(user_id)));
create policy "suspended: no posting" on public.items as restrictive for insert to authenticated with check (not public.is_suspended(auth.uid()));
create policy "suspended: no asking" on public.needs as restrictive for insert to authenticated with check (not public.is_suspended(auth.uid()));
create policy "suspended: no requests" on public.requests as restrictive for insert to authenticated with check (not public.is_suspended(auth.uid()));
create policy "suspended: no messages" on public.messages as restrictive for insert to authenticated with check (not public.is_suspended(auth.uid()));
create policy "suspended: no files" on storage.objects as restrictive for insert to authenticated with check (not public.is_suspended(auth.uid()));

alter table public.reports add column about uuid references public.profiles (id) on delete set null; -- the person behind the reported post
create index reports_about on public.reports (about);
update public.reports r set about = case r.target_type
  when 'user' then (select p.id from public.profiles p where p.id = r.target_id)
  when 'item' then (select i.owner from public.items i where i.id = r.target_id)
  else (select n.user_id from public.needs n where n.id = r.target_id) end;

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
  if (select count(distinct reporter) from public.reports where about = person and not resolved) >= 3 then
    insert into public.suspensions (id) values (person) on conflict do nothing;
  end if;
end $$;

-- Lists: open and reserved posts, by distance or by district or tehsil ------------

drop index public.items_open_place;
create index items_open_place on public.items (lat, lng) where status in ('available', 'reserved');
create index items_open_district on public.items (district) where status in ('available', 'reserved');

drop function public.nearby_items(float8, float8, float8, text, text, boolean);
create function public.nearby_items(
  my_lat float8, my_lng float8, radius_km float8, cat text default null, q text default null, by_distance boolean default false,
  in_district text default null, in_tehsil text default null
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
  order by case when by_distance then d.km end, i.created_at desc
  limit 100;
$$;

drop function public.nearby_needs(float8, float8, float8, text);
create function public.nearby_needs(my_lat float8, my_lng float8, radius_km float8, cat text default null,
  in_district text default null, in_tehsil text default null)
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
  order by n.created_at desc
  limit 100;
$$;

revoke execute on function public.may_see(text), public.is_suspended(uuid), public.tidy_post(), public.note_closing(), public.close_item(uuid), public.old_closed_items(),
  public.remove_closed_item(uuid), public.view_item(uuid), public.check_age(), public.save_profile(text, text, date),
  public.nearby_items(float8, float8, float8, text, text, boolean, text, text),
  public.nearby_needs(float8, float8, float8, text, text, text) from public, anon, authenticated;
grant execute on function public.may_see(text), public.is_suspended(uuid), public.close_item(uuid), public.view_item(uuid), public.save_profile(text, text, date),
  public.nearby_items(float8, float8, float8, text, text, boolean, text, text),
  public.nearby_needs(float8, float8, float8, text, text, text) to authenticated;
grant execute on function public.old_closed_items(), public.remove_closed_item(uuid) to service_role;

notify pgrst, 'reload schema';
