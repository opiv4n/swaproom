-- Project cards: extra cards that belong to one person's main card
alter table public.cards add column if not exists parent_id uuid references public.cards(id) on delete cascade;
create index if not exists cards_parent_idx on public.cards(parent_id);
