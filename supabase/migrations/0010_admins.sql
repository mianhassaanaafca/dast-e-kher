-- Master accounts: they see every post on one page and can delete any of them.
-- Only the project's owner can add one, in the Supabase SQL editor (put in the email the person signs in with):
--   insert into public.admins (id) select id from auth.users where email = 'NAME@EXAMPLE.COM';
-- To take it back, delete the person's row in admins. Nobody can do either from the app.

create table public.admins (
  id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
create policy "read own admin row" on public.admins for select to authenticated using (id = auth.uid());

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where id = auth.uid()) and not public.is_suspended(auth.uid());
$$;

-- Every post, newest first, also the hidden and closed ones. `reports` counts the open reports on it.
create function public.all_posts(q text default null, skip int default 0, take int default 24)
returns table (kind text, id uuid, title text, description text, category text, photos text[], area text, status text,
  created_at timestamptz, owner_name text, reports bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query
    select x.kind, x.id, x.title, x.description, x.category, x.photos, x.area, x.status, x.created_at, p.name,
      (select count(*) from public.reports r where r.target_type = x.kind and r.target_id = x.id and not r.resolved)
    from (
      select 'item'::text as kind, i.id, i.owner, i.title, i.description, i.category, i.photos, i.area, i.status, i.created_at from public.items i
      union all
      select 'need', n.id, n.user_id, n.title, n.description, n.category, '{}'::text[], n.area, n.status, n.created_at from public.needs n
    ) x
    join public.profiles p on p.id = x.owner
    where all_posts.q is null
      or position(lower(all_posts.q) in lower(x.title || ' ' || x.description || ' ' || x.area || ' ' || p.name)) > 0
    order by x.created_at desc, x.id
    limit least(greatest(take, 1), 100) offset greatest(skip, 0);
end $$;

-- Deletes one post and answers with its photos, which the app then removes from storage. Reports about the post
-- stay, because three of them suspend the person who posted it.
create function public.admin_delete_post(kind text, post uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare gone text[];
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  if kind = 'item' then delete from public.items i where i.id = post returning i.photos into gone;
  elsif kind = 'need' then delete from public.needs n where n.id = post returning '{}'::text[] into gone;
  end if;
  if gone is null then raise exception 'not_available'; end if;
  return gone;
end $$;

revoke execute on function public.is_admin(), public.all_posts(text, int, int), public.admin_delete_post(text, uuid) from public, anon;
grant execute on function public.is_admin(), public.all_posts(text, int, int), public.admin_delete_post(text, uuid) to authenticated;

create policy "admins see photos" on storage.objects for select to authenticated using (bucket_id = 'photos' and public.is_admin());
create policy "admins delete photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and public.is_admin());
