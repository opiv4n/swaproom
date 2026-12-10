-- Inbox: when someone sends you their card you can wave back.
alter table public.swaps add column if not exists waved_at timestamptz;
revoke update on public.swaps from anon, authenticated;
grant update (waved_at) on public.swaps to anon, authenticated;
drop policy if exists "swaps wave" on public.swaps;
create policy "swaps wave" on public.swaps for update using (true) with check (true);
