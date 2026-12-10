"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ArrowLeftRight, Check, Download, Share2 } from "lucide-react";
import BuilderCard from "./BuilderCard";
import LinkCards from "./LinkCards";
import { CardCreator } from "./Sheets";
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

  useEffect(() => {
    setUrl(window.location.href.split("?")[0]);
    (async () => {
      const { data } = await supabase.from("cards").select("*").eq("id", id).maybeSingle();
      if (!data) return setMissing(true);
      const c = data as Card;
      setCard(c);
      const { data: r } = await supabase.from("rooms").select("*").eq("slug", c.room_slug).maybeSingle();
      setRoom((r as Room) ?? { slug: c.room_slug, name: titleFromSlug(c.room_slug), location: null, created_at: "" });
      const me = getMyCardId(c.room_slug);
      if (me === c.id) setState("mine");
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
          </div>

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
