"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Globe, Palette, Rocket } from "lucide-react";
import BuilderCard from "./BuilderCard";
import Studio from "./Studio";
import { LOOKS, handleOf, hostOf, linkKind, type LinkCard } from "./LinkCards";
import { supabase, type Card } from "@/lib/swaproom";

export const STYLES = ["brand", "techie", "pixel", "creative", "pink", "anime", "cartoon"] as const;
export const STYLE_NAME: Record<string, string> = { brand: "Brand", techie: "Techie", pixel: "Pixel", creative: "Creative", pink: "Soft pink", anime: "Anime", cartoon: "Cartoon" };

export type Slide = { key: string; kind: string; url: string; title?: string | null; image?: string | null };

export function slidesFor(card: Card, links: LinkCard[]): Slide[] {
  const out: Slide[] = [];
  const seen = new Set<string>();
  const add = (s: Slide) => {
    const id = s.kind + ":" + s.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
    const kindOnce = ["linkedin", "github", "x", "instagram", "tiktok"].includes(s.kind) ? s.kind : id;
    if (seen.has(kindOnce) || seen.has(id)) return;
    seen.add(kindOnce);
    seen.add(id);
    out.push(s);
  };
  if (card.linkedin) add({ key: "li", kind: "linkedin", url: `https://www.linkedin.com/in/${card.linkedin}` });
  if (card.github) add({ key: "gh", kind: "github", url: `https://github.com/${card.github}` });
  if (card.x_handle) add({ key: "x", kind: "x", url: `https://x.com/${card.x_handle}` });
  if (card.project_url) add({ key: "proj", kind: linkKind(card.project_url) === "web" ? "project" : linkKind(card.project_url), url: card.project_url });
  for (const l of links) add({ key: l.id, kind: l.kind, url: l.url, title: l.title, image: l.image });
  return out;
}

export function LinkSlide({ s, name, style, onStyle }: { s: Slide; name: string; style: string; onStyle?: () => void }) {
  const look = LOOKS[s.kind] ?? LOOKS.web;
  const social = !["project", "web", "youtube"].includes(s.kind);
  const photo = s.image && !social;
  return (
    <a
      href={s.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`link-slide slide-${style} relative flex min-h-[360px] flex-col overflow-hidden rounded-[22px] p-5 transition active:scale-[0.98]`}
      style={{ background: look.bg, color: look.ink }}
    >
      {onStyle && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onStyle();
          }}
          className="slide-style-btn absolute right-4 top-4 z-10 flex h-9 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-semibold text-white backdrop-blur"
        >
          <Palette size={14} /> {STYLE_NAME[style]}
        </button>
      )}
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={s.image!} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      {photo && <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/10" />}
      <div className="relative flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: photo ? "#fff" : look.sub }}>
        <span className="flex items-center gap-1.5">
          {s.kind === "project" ? <Rocket size={13} /> : s.kind === "web" ? <Globe size={13} /> : null}
          {name.split(" ")[0]}&apos;s {look.label}
        </span>
      </div>
      <div className="relative mt-auto" style={{ color: photo ? "#fff" : look.ink }}>
        {social ? (
          <>
            <div className="text-[88px] font-black leading-[0.85] tracking-tight">{look.mark}</div>
            <div className="mt-4 truncate text-2xl font-bold">{handleOf(s.url)}</div>
          </>
        ) : (
          <>
            <div className="line-clamp-3 text-3xl font-bold leading-[1.05]">{s.title || hostOf(s.url)}</div>
            <div className="mt-2 truncate text-sm opacity-80">{hostOf(s.url)}</div>
          </>
        )}
        <span className="mt-5 flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-base font-semibold text-black">
          {social ? `Open ${look.label}` : s.kind === "youtube" ? "Watch" : "Visit site"} <ArrowUpRight size={18} />
        </span>
      </div>
    </a>
  );
}

export default function CardStack({
  card,
  roomName,
  isMine,
  swapped,
  onSwap,
  big,
  delay,
  vertical,
}: {
  card: Card;
  roomName: string;
  isMine?: boolean;
  swapped?: boolean;
  onSwap?: (c: Card) => void;
  big?: boolean;
  delay?: number;
  vertical?: boolean;
}) {
  const [c, setC] = useState(card);
  useEffect(() => setC(card), [card]);
  const [studio, setStudio] = useState(false);
  const [links, setLinks] = useState<LinkCard[]>([]);
  const [styles, setStyles] = useState<Record<string, string>>(card.slide_styles ?? {});
  useEffect(() => setStyles(card.slide_styles ?? {}), [card.slide_styles]);
  function cycle(key: string) {
    const cur = styles[key] ?? "brand";
    const next = STYLES[(STYLES.indexOf(cur as (typeof STYLES)[number]) + 1) % STYLES.length];
    const all = { ...styles, [key]: next };
    setStyles(all);
    supabase.from("cards").update({ slide_styles: all }).eq("id", card.id).then(() => {});
  }
  const [i, setI] = useState(0);
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () =>
      supabase
        .from("link_cards")
        .select("*")
        .eq("card_id", card.id)
        .order("created_at")
        .then(({ data }: { data: unknown }) => setLinks((data as LinkCard[]) ?? []));
    load();
    const on = (e: Event) => (e as CustomEvent).detail === card.id && load();
    window.addEventListener("supaswap:links", on);
    return () => window.removeEventListener("supaswap:links", on);
  }, [card.id]);
  useEffect(() => setStyles(c.slide_styles ?? {}), [c.slide_styles]);

  const slides = slidesFor(c, links);
  const total = slides.length + 1;

  if (vertical)
    return (
      <div className="card-stack space-y-4">
        <BuilderCard card={card} roomName={roomName} isMine={isMine} swapped={swapped} onSwap={onSwap} big={big} delay={delay} />
        {slides.map((s) => (
          <LinkSlide key={s.key} s={s} name={card.name} style={styles[s.key] ?? "brand"} />
        ))}
      </div>
    );

  return (
    <div className="card-stack relative">
      <div
        ref={rail}
        onScroll={(e) => {
          const el = e.currentTarget;
          setI(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="stack-rail flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        <div className="w-full shrink-0 snap-center snap-always">
          <BuilderCard card={c} roomName={roomName} isMine={isMine} swapped={swapped} onSwap={onSwap} big={big} delay={delay} />
        </div>
        {slides.map((s) => (
          <div key={s.key} className="w-full shrink-0 snap-center snap-always px-[2px]">
            <LinkSlide s={s} name={card.name} style={styles[s.key] ?? "brand"} onStyle={isMine ? () => cycle(s.key) : undefined} />
          </div>
        ))}
      </div>
      {total > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5">
          {Array.from({ length: total }).map((_, k) => (
            <button
              key={k}
              aria-label={`Card ${k + 1}`}
              onClick={() => rail.current?.scrollTo({ left: k * rail.current.clientWidth, behavior: "smooth" })}
              className={`h-1.5 rounded-full transition-all ${k === i ? "w-5 bg-accent" : "w-1.5 bg-white/25"}`}
            />
          ))}
          {i === 0 && <span className="ml-2 text-xs text-muted">swipe for {total - 1} more →</span>}
        </div>
      )}
      {isMine && (
        <>
          <button
            onClick={() => setStudio(true)}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-accent/50 bg-accent/10 text-[15px] font-semibold text-accent active:scale-[0.98]"
          >
            <Palette size={17} /> Design my cards
          </button>
          <Studio
            open={studio}
            onClose={() => setStudio(false)}
            card={c}
            links={links}
            roomName={roomName}
            onCard={setC}
            onLinks={setLinks}
          />
        </>
      )}
    </div>
  );
}
