-- Someone who asked for an item can take the request back. If they had been chosen, the item opens again.
-- Declined requests stay, so nobody can ask again after a no.
create function public.cancel_request(req uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.requests; i public.items;
begin
  select * into i from public.items where id = (select item_id from public.requests where id = req and user_id = auth.uid()) for update;
  select * into r from public.requests where id = req and user_id = auth.uid();
  if i.id is null or r.id is null then raise exception 'not_allowed'; end if;
  if r.status = 'declined' or i.status = 'given' then raise exception 'not_available'; end if;
  delete from public.requests where id = req;
  if r.status = 'chosen' then update public.items set status = 'available' where id = i.id and status = 'reserved'; end if;
end $$;
revoke execute on function public.cancel_request(uuid) from public, anon;
grant execute on function public.cancel_request(uuid) to authenticated;
