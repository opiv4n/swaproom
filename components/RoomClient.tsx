"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Inbox, LayoutGrid, Plus, QrCode, Wallet } from "lucide-react";
import BuilderCard, { Avatar } from "./BuilderCard";
import PeopleDeck from "./PeopleDeck";
import { StudioHost } from "./Studio";
import CardStack from "./CardStack";
import HandleChips from "./HandleChips";
import { CardCreator, InboxSheet, QrSheet, SpaceSwitcher, WalletSheet } from "./Sheets";
import {
  type Card,
  type Room,
  type Swap,
  burst,
  getMyCardId,
  setMyCardId,
  supabase,
  titleFromSlug,
  uid,
} from "@/lib/swaproom";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "builder", label: "⚡ Builder" },
  { id: "founder", label: "🚀 Founder" },
  { id: "designer", label: "🎨 Designer" },
  { id: "ai", label: "🤖 AI" },
  { id: "collab", label: "Open to Collab" },
] as const;

type Toast = { id: number; text: string };

export default function RoomClient({ slug }: { slug: string }) {
  const [room, setRoom] = useState<Room>({ slug, name: titleFromSlug(slug), location: null, created_at: "" });
  const [cards, setCards] = useState<Card[]>([]);
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [myId, setMyId] = useState<string | null>(null);
  const [online, setOnline] = useState(1);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [origin, setOrigin] = useState("");

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [heroLink, setHeroLink] = useState("");
  const [deck, setDeck] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(`supaswap:seen:${slug}`) ?? "[]"));
    } catch {}
  }, [slug]);
  const [startLink, setStartLink] = useState("");
  const [pendingSwap, setPendingSwap] = useState<Card | null>(null);
  const [qr, setQr] = useState<null | "room" | "me">(null);
  const [spacesOpen, setSpacesOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  const myIdRef = useRef<string | null>(null);
  const cardsRef = useRef<Card[]>([]);
  useEffect(() => {
    myIdRef.current = myId;
    cardsRef.current = cards;
  }, [myId, cards]);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  // initial load
  useEffect(() => {
    setOrigin(window.location.origin);
    setMyId(getMyCardId(slug));
    if (new URLSearchParams(window.location.search).get("qr") === "1") {
      setQr("room");
      window.history.replaceState(null, "", `/room/${slug}`);
    }
    (async () => {
      const { data: r } = await supabase.from("rooms").select("*").eq("slug", slug).maybeSingle();
      if (r) setRoom(r as Room);
      else {
        // unknown space in the URL: open it on the spot
        const fresh = { slug, name: titleFromSlug(slug), location: null };
        await supabase.from("rooms").insert(fresh);
      }
      const [{ data: cs }, { data: ss }] = await Promise.all([
        supabase.from("cards").select("*").eq("room_slug", slug).is("parent_id", null).order("created_at", { ascending: false }).limit(500),
        supabase.from("swaps").select("*").eq("room_slug", slug).order("created_at", { ascending: false }).limit(1000),
      ]);
      setCards((cs ?? []) as Card[]);
      setSwaps((ss ?? []) as Swap[]);
      setLoaded(true);
    })();
  }, [slug]);

  // realtime: presence + new cards + swap counts + swaps
  useEffect(() => {
    const presenceKey = getMyCardId(slug) ?? `guest-${uid()}`;
    const ch = supabase.channel(`room:${slug}`, { config: { presence: { key: presenceKey } } });
    ch.on("presence", { event: "sync" }, () => setOnline(Math.max(1, Object.keys(ch.presenceState()).length)))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "cards", filter: `room_slug=eq.${slug}` }, (p) => {
        const c = p.new as Card;
        if (c.parent_id) return;
        setCards((cs) => (cs.some((x) => x.id === c.id) ? cs : [c, ...cs]));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "cards", filter: `room_slug=eq.${slug}` }, (p) => {
        const c = p.new as Card;
        setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, ...c } : x)));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "swaps", filter: `room_slug=eq.${slug}` }, (p) => {
        const s = p.new as Swap;
        setSwaps((ss) => (ss.some((x) => x.id === s.id) ? ss : [s, ...ss]));
        const me = myIdRef.current;
        if (me && s.to_card === me) {
          const from = cardsRef.current.find((c) => c.id === s.from_card);
          toast(`📥 ${from?.name ?? "Someone"} sent you their card`);
          burst();
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "swaps", filter: `room_slug=eq.${slug}` }, (p) => {
        const s = p.new as Swap;
        setSwaps((ss) => ss.map((x) => (x.id === s.id ? { ...x, ...s } : x)));
        const me = myIdRef.current;
        if (me && s.from_card === me && s.waved_at) {
          const to = cardsRef.current.find((c) => c.id === s.to_card);
          toast(`👋 ${to?.name ?? "Someone"} waved back`);
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await ch.track({ at: Date.now() });
      });
    return () => {
      supabase.removeChannel(ch);
    };
  }, [slug, toast]);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const myCard = myId ? byId.get(myId) ?? null : null;

  const walletIds = useMemo(() => {
    const ids = new Set<string>();
    if (!myId) return ids;
    swaps.forEach((s) => {
      if (s.from_card === myId) ids.add(s.to_card);
      if (s.to_card === myId) ids.add(s.from_card);
    });
    return ids;
  }, [swaps, myId]);
  const walletCards = useMemo(() => [...walletIds].map((id) => byId.get(id)).filter(Boolean) as Card[], [walletIds, byId]);
  const inbox = useMemo(
    () =>
      swaps
        .filter((s) => myId && s.to_card === myId)
        .map((s) => ({ swap: s, card: byId.get(s.from_card) }))
        .filter((x): x is { swap: Swap; card: Card } => !!x.card),
    [swaps, myId, byId],
  );
  const unread = inbox.filter((x) => !seen.includes(x.swap.id)).length;
  function openInbox() {
    setInboxOpen(true);
    const ids = inbox.map((x) => x.swap.id);
    setSeen(ids);
    try {
      localStorage.setItem(`supaswap:seen:${slug}`, JSON.stringify(ids));
    } catch {}
  }
  async function wave(s: Swap) {
    const at = new Date().toISOString();
    setSwaps((ss) => ss.map((x) => (x.id === s.id ? { ...x, waved_at: at } : x)));
    await supabase.from("swaps").update({ waved_at: at }).eq("id", s.id);
    toast("👋 Waved back");
  }

  const doSwap = useCallback(
    async (target: Card, me: string) => {
      if (target.id === me) return;
      const { data, error } = await supabase
        .from("swaps")
        .insert({ room_slug: slug, from_card: me, to_card: target.id })
        .select()
        .single();
      if (error) {
        if (error.code === "23505") toast(`Already swapped with ${target.name}`);
        else toast("Swap failed, try again");
        return;
      }
      setSwaps((ss) => (ss.some((x) => x.id === data.id) ? ss : [data as Swap, ...ss]));
      // optimistic count bump; realtime UPDATE then sets the true number
      setCards((cs) => cs.map((c) => (c.id === target.id || c.id === me ? { ...c, swap_count: c.swap_count + 1 } : c)));
      toast(`🤝 Swapped cards with ${target.name}!`);
      burst();
    },
    [slug, toast],
  );

  function onSwap(target: Card) {
    if (!myId || !myCard) {
      setPendingSwap(target);
      setCreatorOpen(true);
      return;
    }
    doSwap(target, myId);
  }

  async function onCreated(c: Card) {
    setMyCardId(slug, c.id);
    setMyId(c.id);
    setCards((cs) => (cs.some((x) => x.id === c.id) ? cs : [c, ...cs]));
    setCreatorOpen(false);
    toast("✨ Your card is live in the room");
    burst();
    if (pendingSwap) {
      const t = pendingSwap;
      setPendingSwap(null);
      setTimeout(() => doSwap(t, c.id), 500);
    }
  }

  const visible = useMemo(() => {
    const list = cards.filter((c) =>
      filter === "all" ? true : filter === "collab" ? c.open_to_collab : c.archetype === filter,
    );
    // my card first
    return list.sort((a, b) => (a.id === myId ? -1 : b.id === myId ? 1 : 0));
  }, [cards, filter, myId]);

  const ticker = useMemo(
    () =>
      swaps
        .slice(0, 6)
        .map((s) => ({ id: s.id, a: byId.get(s.from_card)?.name.split(" ")[0], b: byId.get(s.to_card)?.name.split(" ")[0] }))
        .filter((t) => t.a && t.b),
    [swaps, byId],
  );
  const [tickIdx, setTickIdx] = useState(0);
  useEffect(() => {
    if (ticker.length < 2) return;
    const i = setInterval(() => setTickIdx((n) => n + 1), 3200);
    return () => clearInterval(i);
  }, [ticker.length]);
  const tick = ticker.length ? ticker[tickIdx % ticker.length] : null;

  const openMyQr = () => (myCard ? setQr("me") : (setPendingSwap(null), setCreatorOpen(true)));

  return (
    <div className="min-h-[100dvh] pb-28 sm:pb-12">
      {/* top bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
          <a href={`/room/${slug}`} className="mr-1 flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-[15px] font-bold text-[#2b1200]">⇄</span>
            <span className="hidden sm:inline">SupaSwap</span>
          </a>
          <button
            onClick={() => setSpacesOpen(true)}
            className="flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm hover:border-white/20"
          >
            <span className="truncate">📍 {room.name}</span>
            <ChevronDown size={15} className="shrink-0 text-muted" />
          </button>
          <span className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm">
            <span className="live-dot h-2 w-2 rounded-full bg-accent" />
            <span className="tabular-nums">{online}</span>
            <span className="hidden text-muted md:inline">here now</span>
          </span>
          {myCard && (
            <button
              onClick={openInbox}
              aria-label={`Inbox, ${unread} new`}
              className="relative ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line hover:bg-white/5 sm:ml-0"
            >
              <Inbox size={17} />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-[#2b1200]">
                  {unread}
                </span>
              )}
            </button>
          )}
          <div className="ml-auto hidden items-center gap-2 sm:flex">
            <button onClick={() => setWalletOpen(true)} className="flex h-10 items-center gap-2 rounded-full border border-line px-3.5 text-sm hover:bg-white/5">
              <Wallet size={16} /> My Wallet ({walletCards.length})
            </button>
            <button onClick={() => setQr("room")} className="flex h-10 items-center gap-2 rounded-full bg-white px-3.5 text-sm font-semibold text-black">
              <QrCode size={16} /> Room QR
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        {/* hero line */}
        <section className="pb-4 pt-6 sm:pt-10">
          <h1 className="max-w-2xl text-[28px] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Everyone here, as a card.
            <span className="text-muted"> Swap in one tap. At events, cafés, the library, anywhere people are.</span>
          </h1>
          <div className="mt-4 flex h-8 items-center">
            {tick ? (
              <span key={tick.id + tickIdx} className="tick inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/5 px-3 py-1 text-sm text-zinc-200">
                ⚡ <b className="font-medium">{tick.a}</b> ⇄ <b className="font-medium">{tick.b}</b> just swapped cards
              </span>
            ) : (
              <span className="text-sm text-muted">
                {cards.length} cards in {room.name}
                {room.location ? ` · ${room.location}` : ""}
              </span>
            )}
          </div>
        </section>

        {!myCard && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!heroLink.trim()) return setCreatorOpen(true);
              setPendingSwap(null);
              setStartLink(heroLink.trim());
              setCreatorOpen(true);
            }}
            className="hero-paste mb-6 rounded-3xl border border-accent/40 p-4 sm:p-5"
          >
            <p className="text-lg font-semibold sm:text-xl">Get your card in 5 seconds</p>
            <p className="mt-0.5 text-sm text-muted">Type your @handle or paste any link. We fill in the rest.</p>
            <div className="mt-3 flex gap-2">
              <input
                value={heroLink}
                onChange={(e) => setHeroLink(e.target.value)}
                inputMode="url"
                autoCapitalize="none"
                placeholder="@yourhandle or a link"
                className="h-14 min-w-0 flex-1 rounded-2xl border border-line bg-bg px-4 text-base outline-none focus:border-accent"
              />
              <button className="h-14 shrink-0 rounded-2xl bg-accent px-5 text-base font-semibold text-[#2b1200] active:scale-[0.97]">
                Make my card
              </button>
            </div>
            <HandleChips
              value={heroLink}
              onPick={(u) => {
                setStartLink(u);
                setCreatorOpen(true);
              }}
            />
          </form>
        )}

        {loaded && cards.filter((c) => c.id !== myId).length > 0 && (
          <button
            onClick={() => setDeck(true)}
            className="deck-cta mb-5 flex w-full items-center gap-4 rounded-3xl border border-white/10 bg-[#141417] p-4 text-left transition active:scale-[0.99]"
          >
            <span className="flex -space-x-3">
              {cards.filter((c) => c.id !== myId).slice(0, 4).map((c) => (
                <span key={c.id} className="h-10 w-10 overflow-hidden rounded-full ring-2 ring-[#141417]">
                  <Avatar card={c} size={40} />
                </span>
              ))}
            </span>
            <span className="flex-1">
              <span className="block font-semibold">Meet everyone here</span>
              <span className="block text-sm text-muted">Swipe through people and their projects</span>
            </span>
            <span className="text-2xl text-accent">→</span>
          </button>
        )}

        {/* filters */}
        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`h-10 shrink-0 rounded-full border px-4 text-sm transition ${
                filter === f.id ? "border-white bg-white font-medium text-black" : "border-line text-zinc-400 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* cards */}
        {!loaded ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[360px] animate-pulse rounded-[22px] bg-surface" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line py-16 text-center">
            <p className="text-lg font-medium">No cards here yet</p>
            <p className="mt-1 text-muted">Be the first one in {room.name}.</p>
            <button onClick={() => setCreatorOpen(true)} className="mt-5 h-12 rounded-xl bg-accent px-5 font-semibold text-[#2b1200]">
              Drop your card
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((c, i) => (
              <CardStack
                key={c.id}
                card={c}
                roomName={room.name}
                isMine={c.id === myId}
                swapped={walletIds.has(c.id)}
                onSwap={onSwap}
                delay={Math.min(i, 8) * 40}
              />
            ))}
          </div>
        )}

        <footer className="mt-12 text-center text-xs text-muted">
          Built live at Supabase Builder Day Toronto · Postgres + Realtime + Storage
        </footer>
      </main>

      <PeopleDeck
        open={deck}
        onClose={() => setDeck(false)}
        people={cards}
        roomName={room.name}
        myId={myId}
        walletIds={walletIds}
        onSwap={onSwap}
      />

      {/* desktop floating CTA */}
      {!myCard && loaded && (
        <button
          onClick={() => setCreatorOpen(true)}
          className="fixed bottom-6 left-1/2 z-30 hidden h-14 -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-6 text-base font-semibold text-[#2b1200] shadow-[0_10px_40px_-8px_rgba(255,138,31,0.55)] sm:flex"
        >
          <Plus size={20} /> Drop Your Card (10s)
        </button>
      )}

      {/* mobile bottom bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md sm:hidden">
        <div className="grid grid-cols-4 items-end px-2 pt-2">
          <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-zinc-300">
            <LayoutGrid size={20} /> Room
          </button>
          {myCard ? (
            <button onClick={() => setQr("room")} className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-zinc-300">
              <QrCode size={20} /> Room QR
            </button>
          ) : (
            <button
              onClick={() => setCreatorOpen(true)}
              className="mx-1 flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-accent text-[11px] font-semibold text-[#2b1200]"
            >
              <Plus size={20} /> Drop Card
            </button>
          )}
          <button onClick={() => setWalletOpen(true)} className="relative flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-zinc-300">
            <Wallet size={20} /> Wallet
            {walletCards.length > 0 && (
              <span className="absolute right-[22%] top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-[#2b1200]">
                {walletCards.length}
              </span>
            )}
          </button>
          <button onClick={openMyQr} className="flex h-14 flex-col items-center justify-center gap-1 text-[11px] text-zinc-300">
            <QrCode size={20} /> My QR
          </button>
        </div>
      </nav>

      {/* toasts */}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} className="tick rounded-2xl border border-accent/30 bg-[#1f1208] px-4 py-3 text-[15px] font-medium shadow-xl">
            {t.text}
          </div>
        ))}
      </div>

      <CardCreator
        open={creatorOpen}
        onClose={() => {
          setCreatorOpen(false);
          setPendingSwap(null);
          setStartLink("");
        }}
        room={room}
        onCreated={(c) => {
          setStartLink("");
          setHeroLink("");
          onCreated(c);
        }}
        initialLink={startLink}
        swapTargetName={pendingSwap?.name.split(" ")[0] ?? null}
      />
      <QrSheet
        open={qr === "room"}
        onClose={() => setQr(null)}
        url={`${origin}/room/${slug}`}
        title={`Join ${room.name}`}
        sub="Scan to drop your card and swap"
      />
      {myCard && (
        <QrSheet
          open={qr === "me"}
          onClose={() => setQr(null)}
          url={`${origin}/c/${myCard.id}`}
          title="My card"
          sub="Scan to swap cards with me"
          onDesign={() => {
            setQr(null);
            setStudioOpen(true);
          }}
        />
      )}
      {myCard && (
        <StudioHost
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          card={myCard}
          roomName={room.name}
          onCard={(c) => setCards((cs) => cs.map((x) => (x.id === c.id ? { ...x, ...c } : x)))}
        />
      )}
      <SpaceSwitcher open={spacesOpen} onClose={() => setSpacesOpen(false)} current={slug} />
      <InboxSheet open={inboxOpen} onClose={() => setInboxOpen(false)} items={inbox} roomName={room.name} onWave={wave} />
      <WalletSheet open={walletOpen} onClose={() => setWalletOpen(false)} cards={walletCards} roomName={room.name} />
    </div>
  );
}
