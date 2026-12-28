-- The giver can talk to anyone who asked before deciding. Opening the chat promises nothing:
-- the item stays available and the request stays pending until choose_request.
create function public.chat_with_asker(req uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.requests; i public.items; chat uuid;
begin
  select * into r from public.requests where id = req;
  select * into i from public.items where id = r.item_id;
  if i.id is null or i.owner is distinct from auth.uid() or public.is_blocked(r.user_id) then raise exception 'not_allowed'; end if;
  if i.status not in ('available', 'reserved') then raise exception 'not_available'; end if;
  insert into public.chats (item_id, title, giver, taker) values (i.id, i.title, i.owner, r.user_id)
    on conflict (item_id, taker) do update set title = excluded.title returning id into chat;
  return chat;
end $$;
revoke execute on function public.chat_with_asker(uuid) from public, anon;
grant execute on function public.chat_with_asker(uuid) to authenticated;
