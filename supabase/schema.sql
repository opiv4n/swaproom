-- SwapRoom schema: rooms, cards, swaps + realtime + avatars bucket.
-- Hackathon RLS: anyone can read and add (no login). No update/delete from clients.

create extension if not exists pgcrypto;

create table if not exists public.rooms (
  slug text primary key,
  name text not null,
  location text,
  created_at timestamptz not null default now()
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  room_slug text not null references public.rooms(slug) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  archetype text not null default 'builder' check (archetype in ('builder','founder','designer','ai')),
  building text check (char_length(building) <= 90),
  project_url text,
  x_handle text,
  github text,
  linkedin text,
  looking_for text,
  theme text not null default 'emerald' check (theme in ('emerald','cobalt','amber','obsidian')),
  avatar_url text,
  open_to_collab boolean not null default true,
  swap_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists cards_room_idx on public.cards(room_slug, created_at desc);

create table if not exists public.swaps (
  id uuid primary key default gen_random_uuid(),
  room_slug text not null references public.rooms(slug) on delete cascade,
  from_card uuid not null references public.cards(id) on delete cascade,
  to_card uuid not null references public.cards(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (from_card <> to_card)
);
-- one swap per pair, whichever way round
create unique index if not exists swaps_pair_uidx
  on public.swaps (least(from_card, to_card), greatest(from_card, to_card));

-- swap_count is kept by the database, not the client
create or replace function public.bump_swap_counts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.cards set swap_count = swap_count + 1 where id in (new.from_card, new.to_card);
  return new;
end $$;
drop trigger if exists swaps_bump on public.swaps;
create trigger swaps_bump after insert on public.swaps
  for each row execute function public.bump_swap_counts();

alter table public.rooms enable row level security;
alter table public.cards enable row level security;
alter table public.swaps enable row level security;

drop policy if exists "rooms read" on public.rooms;
drop policy if exists "rooms add" on public.rooms;
drop policy if exists "cards read" on public.cards;
drop policy if exists "cards add" on public.cards;
drop policy if exists "swaps read" on public.swaps;
drop policy if exists "swaps add" on public.swaps;
create policy "rooms read" on public.rooms for select using (true);
create policy "rooms add"  on public.rooms for insert with check (char_length(name) between 1 and 50);
create policy "cards read" on public.cards for select using (true);
create policy "cards add"  on public.cards for insert with check (swap_count = 0);
create policy "swaps read" on public.swaps for select using (true);
create policy "swaps add"  on public.swaps for insert with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert on public.rooms, public.cards, public.swaps to anon, authenticated;

alter table public.cards replica identity full;
alter publication supabase_realtime add table public.cards, public.swaps, public.rooms;

-- avatars bucket (public read, anyone can upload)
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
  on conflict (id) do nothing;
drop policy if exists "avatars read" on storage.objects;
drop policy if exists "avatars upload" on storage.objects;
create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars upload" on storage.objects for insert with check (bucket_id = 'avatars');

-- seed
insert into public.rooms (slug, name, location) values
  ('toronto', 'Toronto Builder Day', 'Queen West, Toronto'),
  ('coffee-club', 'Coffee Club', 'Ossington, Toronto'),
  ('night-shift', 'Night Shift Hackers', 'Online')
on conflict (slug) do nothing;

insert into public.cards (room_slug, name, archetype, building, project_url, github, looking_for, theme) values
  ('toronto', 'Maya Chen', 'founder', 'A TTC delay tracker that texts you before you leave', 'https://example.com', 'mayachen', 'Beta users', 'emerald'),
  ('toronto', 'Alex Okafor', 'ai', 'Voice notes that turn into Linear tickets', null, 'alexok', 'Feedback', 'cobalt'),
  ('toronto', 'Priya Nair', 'designer', 'Tiny UI kit for night-mode dashboards', null, null, 'Co-founder', 'amber'),
  ('toronto', 'Sam Duval', 'builder', 'Pickup soccer finder for Trinity Bellwoods', null, 'samduval', 'Hiring', 'obsidian');
