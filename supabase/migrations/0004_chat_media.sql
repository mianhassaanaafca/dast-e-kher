-- Photos, videos, voice messages and locations in chat. Unlike item photos, chat files are private:
-- only the two people in the chat can open them.
alter table public.messages
  add column kind text not null default 'text' check (kind in ('text','photo','video','voice','location')),
  add column file text,
  add column seconds int check (seconds between 1 and 3600),
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  drop constraint messages_body_check,
  add constraint messages_content check (case
    when kind = 'text' then char_length(btrim(body)) between 1 and 1000 and file is null and lat is null and lng is null
    when kind = 'location' then body = '' and file is null and lat is not null and lng is not null
    else body = '' and file is not null and lat is null and lng is null end);
alter table public.messages alter column body set default '';
grant insert (kind, file, seconds, lat, lng) on public.messages to authenticated;

create or replace function public.check_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_clean(new.body);
  if new.file is not null and new.file not like new.chat_id::text || '/' || new.sender::text || '/%' then
    raise exception 'bad_file';
  end if;
  if (select count(*) from public.messages where sender = new.sender and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too_many_messages';
  end if;
  return new;
end $$;

-- The chat list also says what kind the last message was.
drop function public.my_chats();
create function public.my_chats() returns table (id uuid, item_id uuid, title text, other uuid, other_name text,
  last_body text, last_kind text, last_at timestamptz, unread boolean)
language sql stable set search_path = '' as $$
  select c.id, c.item_id, c.title, o.id, o.name, m.body, m.kind, coalesce(m.created_at, c.created_at),
    coalesce(m.sender <> auth.uid() and m.created_at > case when c.giver = auth.uid() then c.giver_read else c.taker_read end, false)
  from public.chats c
  join public.profiles o on o.id = case when c.giver = auth.uid() then c.taker else c.giver end
  left join lateral (select * from public.messages x where x.chat_id = c.id order by x.created_at desc limit 1) m on true
  where auth.uid() in (c.giver, c.taker) and not public.is_blocked(o.id)
  order by 8 desc;
$$;

-- Files are stored as chat/sender/name. At most 50 a day each, so nobody can fill the storage.
create function public.may_send_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(path))[2] = auth.uid()::text
    and exists (select 1 from public.chats c
      where c.id::text = (storage.foldername(path))[1] and auth.uid() in (c.giver, c.taker)
        and not public.is_blocked(case when c.giver = auth.uid() then c.taker else c.giver end))
    and (select count(*) from storage.objects o where o.bucket_id = 'chat'
      and (storage.foldername(o.name))[2] = auth.uid()::text and o.created_at > now() - interval '1 day') < 50;
$$;

-- Everything this person ever sent, so that deleting an account can remove it.
create function public.my_chat_files() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'chat' and (storage.foldername(o.name))[2] = auth.uid()::text limit 100;
$$;

revoke execute on function public.my_chats(), public.may_send_file(text), public.my_chat_files() from public, anon;
grant execute on function public.my_chats(), public.may_send_file(text), public.my_chat_files() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 20971520, array['image/jpeg','video/mp4','video/quicktime','video/webm','video/3gpp','audio/mp4','audio/webm']);
create policy "read files in own chats" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and ((storage.foldername(name))[2] = auth.uid()::text
    or exists (select 1 from public.chats c where c.id::text = (storage.foldername(storage.objects.name))[1])));
create policy "send files in own chats" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.may_send_file(name));
create policy "delete own chat files" on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text);
