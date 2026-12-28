-- Chat photos, videos and voice messages are kept for 7 days. Text and item photos are not affected.
-- The files themselves can only be removed through the storage service, so the function in
-- supabase/functions/delete-old-chat-files asks for this list and removes them. See the README for the timer.
create function public.old_chat_files() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'chat' and o.created_at < now() - interval '7 days'
  order by o.created_at limit 100;
$$;
revoke execute on function public.old_chat_files() from public, anon, authenticated;
grant execute on function public.old_chat_files() to service_role;
