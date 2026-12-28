// Removes chat files older than 7 days. A timer in the database calls it every hour.
// Calling it at any other time is harmless: it takes no input and only removes files that are already due.
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let deleted = 0;
  for (let round = 0; round < 20; round++) {
    const { data: files, error } = await db.rpc('old_chat_files');
    if (error) return Response.json({ error: error.message }, { status: 500 });
    if (!files.length) break;
    const removed = await db.storage.from('chat').remove(files);
    if (removed.error) return Response.json({ error: removed.error.message }, { status: 500 });
    deleted += files.length;
  }
  return Response.json({ deleted });
});
