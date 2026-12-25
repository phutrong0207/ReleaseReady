-- Login, step 2: close the database to the public key.
-- Run this ONLY after SUPABASE_SERVICE_ROLE_KEY is set on the server and you have logged in successfully,
-- because from now on only the server's secret key can read or write the data.
do $$
declare t text;
begin
  foreach t in array array['testers','steps','results','feedback','messages','notifications','decisions','group_decisions','tickets','drafts','settings','chat_messages','cycles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "prototype full access" on public.%I', t);
  end loop;
end $$;
-- To undo (open the tables to the public key again, as before login):
--   create policy "prototype full access" on public.<table> for all to anon, authenticated using (true) with check (true);
