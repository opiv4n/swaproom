-- Per-card style for each swipe card (link cards), keyed by slide key
alter table public.cards add column if not exists slide_styles jsonb not null default '{}'::jsonb;
revoke update on public.cards from anon, authenticated;
grant update (slide_styles) on public.cards to anon, authenticated;
drop policy if exists "cards style" on public.cards;
create policy "cards style" on public.cards for update using (true) with check (true);
