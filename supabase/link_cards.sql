-- Link cards: each link someone adds becomes its own card on their profile
create table if not exists public.link_cards (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  url text not null check (char_length(url) between 4 and 500),
  kind text not null default 'web',
  title text check (char_length(title) <= 120),
  image text check (char_length(image) <= 800),
  created_at timestamptz not null default now()
);
create index if not exists link_cards_card_idx on public.link_cards(card_id);
alter table public.link_cards enable row level security;
drop policy if exists "link_cards read" on public.link_cards;
create policy "link_cards read" on public.link_cards for select using (true);
drop policy if exists "link_cards insert" on public.link_cards;
create policy "link_cards insert" on public.link_cards for insert with check (true);
grant select, insert on public.link_cards to anon, authenticated;
alter publication supabase_realtime add table public.link_cards;

-- Card vibes: a look you pick so people get your vibe at a glance
alter table public.cards add column if not exists vibe text not null default 'classic'
  check (vibe in ('classic','techie','creative','pink','pixel','anime','cartoon'));
update public.cards set vibe = 'techie' where name = 'Alex Okafor';
update public.cards set vibe = 'pink' where name = 'Priya Nair';
update public.cards set vibe = 'pixel' where name = 'Sam Duval';
