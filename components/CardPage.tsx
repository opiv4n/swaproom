"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowLeftRight, Check, Download, Share2 } from "lucide-react";
import BuilderCard from "./BuilderCard";
import LinkCards from "./LinkCards";
import { CardCreator } from "./Sheets";
import { StudioHost } from "./Studio";
import {
  type Card,
  type Room,
  burst,
  downloadVcf,
  getMyCardId,
  setMyCardId,
  shareLink,
  supabase,
  titleFromSlug,
} from "@/lib/swaproom";

export default function CardPage({ id }: { id: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [missing, setMissing] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "mine">("idle");
  const [creator, setCreator] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [projects, setProjects] = useState<Card[]>([]);
  const [owner, setOwner] = useState<Card | null>(null);
  const [projOpen, setProjOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);

  useEffect(() => {
    setUrl(window.location.href.split("?")[0]);
    (async () => {
      const { data } = await supabase.from("cards").select("*").eq("id", id).maybeSingle();
      if (!data) return setMissing(true);
      const c = data as Card;
      setCard(c);
      if (c.parent_id) {
        const { data: o } = await supabase.from("cards").select("*").eq("id", c.parent_id).maybeSingle();
        setOwner((o as Card) ?? null);
      } else {
        const { data: ps } = await supabase.from("cards").select("*").eq("parent_id", c.id).order("created_at");
        setProjects((ps as Card[]) ?? []);
      }
      const { data: r } = await supabase.from("rooms").select("*").eq("slug", c.room_slug).maybeSingle();
      setRoom((r as Room) ?? { slug: c.room_slug, name: titleFromSlug(c.room_slug), location: null, created_at: "" });
      const me = getMyCardId(c.room_slug);
      if (me === c.id || (c.parent_id && me === c.parent_id)) setState("mine");
      else if (me) {
        const { data: s } = await supabase
          .from("swaps")
          .select("id")
          .or(`and(from_card.eq.${me},to_card.eq.${c.id}),and(from_card.eq.${c.id},to_card.eq.${me})`)
          .limit(1);
        if (s?.length) setState("done");
      }
    })();
    const ch = supabase
      .channel(`card:${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "cards", filter: `id=eq.${id}` }, (p) =>
        setCard((c) => (c ? { ...c, ...(p.new as Card) } : c)),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "cards", filter: `parent_id=eq.${id}` }, (p) =>
        setProjects((ps) => (ps.some((x) => x.id === (p.new as Card).id) ? ps : [...ps, p.new as Card])),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id]);

  async function swapAs(me: string) {
    if (!card) return;
    setState("busy");
    const { error } = await supabase.from("swaps").insert({ room_slug: card.room_slug, from_card: me, to_card: card.id });
    if (error && error.code !== "23505") {
      setState("idle");
      setMsg("Swap failed, try again");
      return;
    }
    setCard((c) => (c && !error ? { ...c, swap_count: c.swap_count + 1 } : c));
    setState("done");
    setMsg(error ? `Already in your wallet` : `🤝 Swapped cards with ${card.name}!`);
    burst();
  }

  function onSwap() {
    if (!card) return;
    const me = getMyCardId(card.room_slug);
    if (me) swapAs(me);
    else setCreator(true);
  }

  if (missing)
    return (
      <div className="grid min-h-[100dvh] place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-medium">This card doesn&apos;t exist anymore.</p>
          <a href="/room/toronto" className="mt-4 inline-block text-accent">Go to the Toronto room →</a>
        </div>
      </div>
    );

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md px-4 pb-safe pt-4">
      <a href={`/room/${card?.room_slug ?? "toronto"}`} className="inline-flex h-11 items-center gap-2 text-sm text-muted hover:text-white">
        <ArrowLeft size={16} /> {room ? `📍 ${room.name}` : "Back to room"}
      </a>
      {!card || !room ? (
        <div className="mt-4 h-[440px] animate-pulse rounded-[22px] bg-surface" />
      ) : (
        <>
          <div className="mt-3">
            <BuilderCard card={card} roomName={room.name} big isMine={state === "mine"} swapped={state === "done"} onSwap={onSwap} />
            {state === "mine" && (
              <>
                <button
                  onClick={() => setStudioOpen(true)}
                  className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-accent/50 bg-accent/10 text-[15px] font-semibold text-accent active:scale-[0.98]"
                >
                  🎨 Design my cards
                </button>
                <StudioHost
                  open={studioOpen}
                  onClose={() => setStudioOpen(false)}
                  card={card}
                  roomName={room.name}
                  onCard={(c) => setCard(c)}
                />
              </>
            )}
          </div>

          {owner && (
            <a href={`/c/${owner.id}`} className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <span className="text-sm text-muted">A project by</span>
              <span className="font-semibold">{owner.name}</span>
              <span className="ml-auto text-sm text-accent">See all their cards →</span>
            </a>
          )}

          {!card.parent_id && (projects.length > 0 || state === "mine") && (
            <section className="mt-8">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
                  Projects {projects.length > 0 && <span className="text-accent">· {projects.length}</span>}
                </h2>
                {state === "mine" && (
                  <button onClick={() => setProjOpen(true)} className="text-sm font-semibold text-accent">
                    + New project card
                  </button>
                )}
              </div>
              {projects.length > 0 ? (
                <div className="project-rail -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
                  {projects.map((p, i) => (
                    <div key={p.id} className="w-[78%] shrink-0 snap-center sm:w-[300px]">
                      <BuilderCard card={p} roomName={room.name} isMine={state === "mine"} swapped={state === "done"} onSwap={onSwap} delay={i * 70} />
                      <a href={`/c/${p.id}`} className="mt-2 block text-center text-sm text-muted hover:text-white">Open project →</a>
                    </div>
                  ))}
                </div>
              ) : (
                <button
                  onClick={() => setProjOpen(true)}
                  className="flex w-full flex-col items-center gap-1 rounded-3xl border border-dashed border-white/20 py-8 text-center hover:border-accent/60"
                >
                  <span className="text-2xl">＋</span>
                  <span className="font-semibold">Make a card for each project</span>
                  <span className="text-sm text-muted">Paste the project link. Pick a different vibe for each.</span>
                </button>
              )}
            </section>
          )}

          <LinkCards cardId={card.id} isMine={state === "mine"} />

          <div className="mt-5 space-y-2">
            {state === "mine" ? (
              <div className="flex flex-col items-center rounded-3xl bg-white p-4 text-black">
                <QRCodeSVG value={url} level="M" marginSize={1} style={{ width: "100%", maxWidth: 280, height: "auto" }} />
                <p className="mt-2 text-sm text-zinc-600">Show this. Anyone who scans can swap with you.</p>
              </div>
            ) : state === "done" ? (
              <div className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-accent/40 bg-accent/10 font-semibold text-accent">
                <Check size={18} /> In your wallet
              </div>
            ) : (
              <button
                onClick={onSwap}
                disabled={state === "busy"}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-base font-semibold text-[#2b1200] active:scale-[0.98] disabled:opacity-50"
              >
                Swap With Me <ArrowLeftRight size={18} />
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => downloadVcf(card, room.name)}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-black"
              >
                <Download size={16} /> Save contact
              </button>
              <button
                onClick={async () => {
                  const r = await shareLink(url, `${card.name} on SupaSwap`);
                  if (r === "copied") setMsg("Link copied");
                }}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold"
              >
                <Share2 size={16} /> Share
              </button>
            </div>
            {msg && <p className="pt-1 text-center text-sm text-accent">{msg}</p>}
          </div>

          <CardCreator
            open={projOpen}
            onClose={() => setProjOpen(false)}
            room={room}
            parentId={card.id}
            onCreated={(p) => {
              setProjOpen(false);
              setProjects((ps) => (ps.some((x) => x.id === p.id) ? ps : [...ps, p]));
              burst();
            }}
          />

          <CardCreator
            open={creator}
            onClose={() => setCreator(false)}
            room={room}
            swapTargetName={card.name.split(" ")[0]}
            onCreated={(mine) => {
              setMyCardId(card.room_slug, mine.id);
              setCreator(false);
              swapAs(mine.id);
            }}
          />
        </>
      )}
    </div>
  );
}
