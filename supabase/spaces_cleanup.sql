-- Everyday Toronto spaces (anyone can also start their own)
insert into public.rooms (slug, name, location) values
  ('library-study-hall', 'Library Study Hall', 'Yonge & Bloor, Toronto'),
  ('kensington-hangout', 'Kensington Hangout', 'Kensington Market, Toronto'),
  ('queen-west-coffee', 'Queen West Coffee Crew', 'Queen West, Toronto')
on conflict (slug) do nothing;
-- remove test link cards
delete from public.link_cards where url like '%supabase%';
