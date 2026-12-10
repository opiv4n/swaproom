"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Globe, Plus, Rocket } from "lucide-react";
import { normalizeUrl, supabase } from "@/lib/swaproom";

export type LinkCard = { id: string; card_id: string; url: string; kind: string; title: string | null; image: string | null };

type Look = { label: string; mark: string; bg: string; ink: string; sub: string };
export const LOOKS: Record<string, Look> = {
  instagram: { label: "Instagram", mark: "IG", bg: "linear-gradient(135deg,#feda75 0%,#fa7e1e 30%,#d62976 65%,#962fbf 100%)", ink: "#fff", sub: "#ffffffcc" },
  linkedin: { label: "LinkedIn", mark: "in", bg: "#0A66C2", ink: "#fff", sub: "#dbe9f8" },
  github: { label: "GitHub", mark: "</>", bg: "#0d1117", ink: "#e6edf3", sub: "#7d8590" },
  x: { label: "X", mark: "𝕏", bg: "#000", ink: "#fff", sub: "#a1a1aa" },
  youtube: { label: "YouTube", mark: "▶", bg: "#FF0033", ink: "#fff", sub: "#ffe0e6" },
  tiktok: { label: "TikTok", mark: "♪", bg: "#010101", ink: "#fff", sub: "#25F4EE" },
  project: { label: "Side project", mark: "", bg: "#FF8A1F", ink: "#2b1200", sub: "#4a2200" },
  web: { label: "Website", mark: "", bg: "#18181b", ink: "#fafafa", sub: "#a1a1aa" },
};

export function linkKind(url: string): string {
  const h = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  if (h.endsWith("instagram.com")) return "instagram";
  if (h.endsWith("linkedin.com")) return "linkedin";
  if (h.endsWith("github.com")) return "github";
  if (h === "x.com" || h.endsWith("twitter.com")) return "x";
  if (h.endsWith("youtube.com") || h === "youtu.be") return "youtube";
  if (h.endsWith("tiktok.com")) return "tiktok";
  if (/\.(vercel\.app|netlify\.app|pages\.dev|lovable\.app|replit\.app|fly\.dev)$/.test(h)) return "project";
  return "web";
}

export function handleOf(url: string) {
  try {
    const u = new URL(url);
    const seg = u.pathname.split("/").filter(Boolean);
    if (u.hostname.includes("linkedin.com") && ["in", "company"].includes(seg[0])) return seg[1] ?? "";
    return seg[0] ? `@${seg[0]}` : u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function LinkTile({ l, i }: { l: LinkCard; i: number }) {
  const look = LOOKS[l.kind] ?? LOOKS.web;
  const social = !["project", "web", "youtube"].includes(l.kind);
  return (
    <a
      href={l.url}
      target="_blank"
      rel="noopener noreferrer"
      className="anim-in group relative flex min-h-[230px] flex-col overflow-hidden rounded-2xl p-3 shadow-lg transition-transform active:scale-[0.97] sm:hover:-translate-y-1"
      style={{ background: look.bg, color: look.ink, animationDelay: `${i * 60}ms`, rotate: `${((i % 3) - 1) * 1.5}deg` }}
    >
      {l.image && !social && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={l.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
      )}
      {l.image && !social && <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />}
      <div className="relative flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: l.image && !social ? "#fff" : look.sub }}>
        <span className="flex items-center gap-1">
          {l.kind === "project" ? <Rocket size={12} /> : l.kind === "web" ? <Globe size={12} /> : null}
          {look.label}
        </span>
        <ArrowUpRight size={14} />
      </div>
      {social ? (
        <div className="relative mt-auto">
          <div className="text-4xl font-black leading-none">{look.mark}</div>
          <div className="mt-2 truncate text-sm font-semibold">{handleOf(l.url)}</div>
        </div>
      ) : (
        <div className="relative mt-auto" style={{ color: l.image ? "#fff" : look.ink }}>
          <div className="line-clamp-3 text-base font-bold leading-tight">{l.title || hostOf(l.url)}</div>
          <div className="mt-1 truncate text-xs opacity-80">{hostOf(l.url)}</div>
        </div>
      )}
      <span
        className="relative mt-3 flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold"
        style={{ background: "#fff", color: "#111" }}
      >
        {social ? `Open ${look.label}` : l.kind === "youtube" ? "Watch" : "Visit site"} <ArrowUpRight size={15} />
      </span>
    </a>
  );
}

export default function LinkCards({ cardId, isMine }: { cardId: string; isMine: boolean }) {
  const [links, setLinks] = useState<LinkCard[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("link_cards")
      .select("*")
      .eq("card_id", cardId)
      .order("created_at")
      .then(({ data }) => setLinks((data as LinkCard[]) ?? []));
    const ch = supabase
      .channel(`links:${cardId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "link_cards", filter: `card_id=eq.${cardId}` }, (p) =>
        setLinks((ls) => (ls.some((x) => x.id === (p.new as LinkCard).id) ? ls : [...ls, p.new as LinkCard])),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [cardId]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const url = normalizeUrl(input.trim());
    if (!url || !url.includes(".")) return setErr("Paste a link, like instagram.com/you");
    setBusy(true);
    setErr(null);
    const kind = linkKind(url);
    let meta: { title?: string; image?: string } = {};
    if (kind === "project" || kind === "web" || kind === "youtube") {
      meta = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`)
        .then((r) => r.json())
        .catch(() => ({}));
    }
    const { data, error } = await supabase
      .from("link_cards")
      .insert({ card_id: cardId, url, kind, title: meta.title ?? null, image: meta.image ?? null })
      .select()
      .single();
    setBusy(false);
    if (error) return setErr("Couldn't add that link. Try again.");
    setLinks((ls) => (ls.some((x) => x.id === data.id) ? ls : [...ls, data as LinkCard]));
    setInput("");
  }

  if (!isMine && links.length === 0) return null;

  return (
    <section className="mt-6">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">
        {isMine ? "Your link cards" : "More cards"} {links.length > 0 && <span className="text-accent">· {links.length}</span>}
      </h2>
      {links.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {links.map((l, i) => (
            <LinkTile key={l.id} l={l} i={i} />
          ))}
        </div>
      )}
      {isMine && (
        <form onSubmit={add} className="mt-3 flex gap-2">
          <input
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setErr(null);
            }}
            inputMode="url"
            autoCapitalize="none"
            placeholder="Paste Instagram, LinkedIn, your site…"
            className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent"
          />
          <button
            disabled={busy}
            className="flex h-12 items-center gap-1 rounded-xl bg-accent px-4 font-semibold text-[#2b1200] active:scale-[0.97] disabled:opacity-50"
          >
            <Plus size={18} /> {busy ? "Adding" : "Add"}
          </button>
        </form>
      )}
      {err && <p className="mt-2 text-sm text-red-400">{err}</p>}
    </section>
  );
}
