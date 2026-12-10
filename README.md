# SwapRoom

Live holographic contact cards for in-person events. Open the link, drop a card in 10 seconds (no sign-up), see who's in the room live, and swap contacts in one tap.

**Live:** https://swaproom-beta.vercel.app

Built solo in 90 minutes at Supabase Builder Day Toronto, 10 Dec 2026.

## How it uses Supabase
- **Postgres:** `rooms`, `cards`, `swaps` tables. A trigger keeps swap counts, and a unique index allows one swap per pair.
- **Realtime Postgres Changes:** new cards, swap counts and swaps appear on every screen instantly.
- **Realtime Presence:** the live "here now" count.
- **Storage:** `avatars` bucket for card photos.

Schema: [`supabase/schema.sql`](supabase/schema.sql)

## Run locally
```bash
cp .env.example .env.local   # add your Supabase URL + anon key
npm install && npm run dev
```
