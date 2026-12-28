// Removes chat files older than 7 days, and posts (with their photos) closed more than 3 days ago.
// A timer in the database calls it every hour. Calling it at any other time is harmless: it takes no
// input and only removes what is already due.
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const must = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  let deleted = 0;
  let posts = 0;
  try {
    for (let round = 0; round < 20; round++) {
      const files = must(await db.rpc('old_chat_files'));
      if (!files.length) break;
      must(await db.storage.from('chat').remove(files));
      deleted += files.length;
    }
    for (let round = 0; round < 20; round++) {
      const items = must(await db.rpc('old_closed_items'));
      if (!items.length) break;
      for (const item of items) {
        must(await db.storage.from('photos').remove(item.photos)); // photos first: if this fails, the next run tries again
        must(await db.rpc('remove_closed_item', { item: item.id }));
        posts++;
      }
    }
    return Response.json({ deleted, posts });
  } catch (e) {
    return Response.json({ error: (e as Error).message, deleted, posts }, { status: 500 });
  }
});
