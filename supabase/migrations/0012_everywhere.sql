-- "Everywhere": a radius of 20,000 km (half way round the world) or more lists every post. Who may see what does not change.
begin;

create index items_open_new on public.items (created_at desc, id) where status in ('available', 'reserved');
create index needs_open_new on public.needs (created_at desc, id) where status = 'open';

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
  km float8 := case when radius_km >= 20000 then 20100 else least(greatest(radius_km, 0), 500) end; -- 20,000 km and more: the whole world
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
  km float8 := case when radius_km >= 20000 then 20100 else least(greatest(radius_km, 0), 500) end; -- 20,000 km and more: the whole world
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

commit;
notify pgrst, 'reload schema';
