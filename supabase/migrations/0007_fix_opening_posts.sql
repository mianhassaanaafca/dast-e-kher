-- Opening a post failed after 0006: "more than one relationship was found for 'items' and 'profiles'".
-- The API treats a table whose primary key is made of two links as a second way from a post to a person.
-- With a key of its own, item_views is no longer such a link. Each person still counts once.
begin;
alter table public.item_views drop constraint item_views_pkey;
alter table public.item_views add constraint item_views_once unique (item_id, viewer);
alter table public.item_views add column id bigint generated always as identity primary key;
commit;
notify pgrst, 'reload schema';
