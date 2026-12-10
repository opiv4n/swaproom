"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Plus, Sparkles } from "lucide-react";
import BuilderCard from "./BuilderCard";
import HandleChips from "./HandleChips";
import { LinkSlide, STYLES, STYLE_NAME, slidesFor } from "./CardStack";
import { LOOKS, linkKind, type LinkCard } from "./LinkCards";
import { VIBES, normalizeUrl, shrinkImage, supabase, uid, type Card, type Vibe } from "@/lib/swaproom";

const STYLE_SWATCH: Record<string, string> = {
  techie: VIBES.techie.swatch,
  pixel: VIBES.pixel.swatch,
  creative: VIBES.creative.swatch,
  pink: VIBES.pink.swatch,
  anime: VIBES.anime.swatch,
  cartoon: VIBES.cartoon.swatch,
};

export default function Studio({
  open,
  onClose,
  card,
  links,
  roomName,
  onCard,
  onLinks,
}: {
  open: boolean;
  onClose: () => void;
  card: Card;
  links: LinkCard[];
  roomName: string;
  onCard: (c: Card) => void;
  onLinks: (l: LinkCard[]) => void;
}) {
  const [sel, setSel] = useState<string>("main");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const slides = slidesFor(card, links);
  const styles = card.slide_styles ?? {};
  const cur = slides.find((s) => s.key === sel);

  function flash() {
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  }
  async function patch(p: Partial<Card>) {
    onCard({ ...card, ...p });
    await supabase.from("cards").update(p).eq("id", card.id);
    flash();
  }
  function setStyle(key: string, st: string) {
    patch({ slide_styles: { ...styles, [key]: st } });
  }
  async function upload(raw: File) {
    setBusy(true);
    const f = await shrinkImage(raw);
    const ext = (f.name.split(".").pop() || "jpg").toLowerCase().slice(0, 5);
    const path = `${card.room_slug}/${uid()}.${ext}`;
    const up = await supabase.storage.from("avatars").upload(path, f, { contentType: f.type, upsert: false });
    if (!up.error) await patch({ avatar_url: supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl });
    else setErr("Photo didn't upload. Try a smaller one.");
    setBusy(false);
  }
  async function addLink(e: React.FormEvent | null, direct?: string) {
    e?.preventDefault();
    const u = normalizeUrl((direct ?? url).trim());
    if (!u || !u.includes(".")) return setErr("Paste a link, like instagram.com/you");
    setBusy(true);
    setErr(null);
    const kind = linkKind(u);
    let meta: { title?: string; image?: string } = {};
    if (["project", "web", "youtube"].includes(kind))
      meta = await fetch(`/api/unfurl?url=${encodeURIComponent(u)}`).then((r) => r.json()).catch(() => ({}));
    const { data, error } = await supabase
      .from("link_cards")
      .insert({ card_id: card.id, url: u, kind, title: meta.title?.slice(0, 120) ?? null, image: meta.image?.slice(0, 800) ?? null })
      .select()
      .single();
    setBusy(false);
    if (error || !data) return setErr("Couldn't add that link.");
    onLinks([...links, data as LinkCard]);
    window.dispatchEvent(new CustomEvent("supaswap:links", { detail: card.id }));
    setUrl("");
    setSel((data as LinkCard).id);
    flash();
  }

  const thumbs = [
    { key: "main", label: "Main card", bg: VIBES[(card.vibe ?? "classic") as Vibe].swatch },
    ...slides.map((s) => {
      const st = styles[s.key] ?? "brand";
      return { key: s.key, label: (LOOKS[s.kind] ?? LOOKS.web).label, bg: st === "brand" ? (LOOKS[s.kind] ?? LOOKS.web).bg : STYLE_SWATCH[st] };
    }),
  ];

  return (
    <div className="studio fixed inset-0 z-[60] flex flex-col bg-[#09090b]">
      <header className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
        <div className="flex-1">
          <p className="text-lg font-semibold leading-tight">My cards</p>
          <p className="text-xs text-muted">{saved ? "Saved ✓ everyone sees it now" : "Tap a card, then make it yours"}</p>
        </div>
        <button onClick={onClose} className="h-10 rounded-full bg-white px-5 text-sm font-semibold text-black">
          Done
        </button>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain pb-10">
        {/* live preview */}
        <div className="studio-stage px-6 pt-5">
          <div key={sel + (cur ? styles[sel] : card.vibe) + card.avatar_url} className="studio-pop pointer-events-none mx-auto max-w-sm">
            {sel === "main" || !cur ? (
              <BuilderCard card={card} roomName={roomName} isMine big />
            ) : (
              <LinkSlide s={cur} name={card.name} style={styles[cur.key] ?? "brand"} />
            )}
          </div>
        </div>

        {/* all my cards */}
        <div className="mt-6 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {thumbs.map((t) => (
            <button key={t.key} onClick={() => setSel(t.key)} className="flex shrink-0 flex-col items-center gap-1.5">
              <span
                className={`block h-[72px] w-[56px] rounded-xl transition ${sel === t.key ? "ring-2 ring-accent ring-offset-2 ring-offset-[#09090b]" : "opacity-70"}`}
                style={{ background: t.bg }}
              />
              <span className={`max-w-[64px] truncate text-[11px] ${sel === t.key ? "font-semibold text-white" : "text-muted"}`}>{t.label}</span>
            </button>
          ))}
          <button onClick={() => setSel("add")} className="flex shrink-0 flex-col items-center gap-1.5">
            <span
              className={`grid h-[72px] w-[56px] place-items-center rounded-xl border border-dashed border-white/25 ${sel === "add" ? "ring-2 ring-accent ring-offset-2 ring-offset-[#09090b]" : ""}`}
            >
              <Plus size={20} />
            </span>
            <span className="text-[11px] text-muted">Add card</span>
          </button>
        </div>

        {/* controls for the selected card */}
        <div className="mx-4 mt-5 rounded-3xl border border-white/10 bg-[#111114] p-4">
          {sel === "main" && (
            <>
              <p className="mb-3 text-sm font-semibold">Vibe</p>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(VIBES) as Vibe[]).map((v) => (
                  <button key={v} onClick={() => patch({ vibe: v })} className="flex flex-col items-center gap-1">
                    <span
                      className={`grid h-12 w-full place-items-center rounded-xl ${card.vibe === v || (!card.vibe && v === "classic") ? "ring-2 ring-accent" : "ring-1 ring-white/10"}`}
                      style={{ background: VIBES[v].swatch }}
                    >
                      {(card.vibe ?? "classic") === v && <Check size={16} className="text-white drop-shadow" />}
                    </span>
                    <span className="text-[11px] text-muted">{VIBES[v].label}</span>
                  </button>
                ))}
              </div>
              <p className="mb-3 mt-5 text-sm font-semibold">Photo</p>
              <div className="flex gap-2">
                <button
                  onClick={() => cam.current?.click()}
                  disabled={busy}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-black"
                >
                  {busy ? "Uploading…" : "📸 Selfie"}
                </button>
                <button
                  onClick={() => file.current?.click()}
                  disabled={busy}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 text-sm"
                >
                  <Camera size={16} /> Upload
                </button>
                {card.avatar_url && (
                  <button onClick={() => patch({ avatar_url: null })} className="flex h-12 items-center gap-1.5 rounded-xl border border-white/15 px-4 text-sm">
                    <Sparkles size={15} /> Use sprite
                  </button>
                )}
              </div>
              <input
                ref={file}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
              <input
                ref={cam}
                type="file"
                accept="image/*"
                capture="user"
                hidden
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </>
          )}

          {cur && (
            <>
              <p className="mb-3 text-sm font-semibold">Style for this card</p>
              <div className="grid grid-cols-4 gap-2">
                {STYLES.map((st) => {
                  const on = (styles[cur.key] ?? "brand") === st;
                  return (
                    <button key={st} onClick={() => setStyle(cur.key, st)} className="flex flex-col items-center gap-1">
                      <span
                        className={`grid h-12 w-full place-items-center rounded-xl ${on ? "ring-2 ring-accent" : "ring-1 ring-white/10"}`}
                        style={{ background: st === "brand" ? (LOOKS[cur.kind] ?? LOOKS.web).bg : STYLE_SWATCH[st] }}
                      >
                        {on && <Check size={16} className="text-white drop-shadow" />}
                      </span>
                      <span className="text-[11px] text-muted">{STYLE_NAME[st]}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {sel === "add" && (
            <form onSubmit={addLink}>
              <p className="text-sm font-semibold">Add a card</p>
              <p className="mb-3 mt-0.5 text-xs text-muted">Paste any link: Instagram, LinkedIn, TikTok, your site, a project.</p>
              <div className="flex gap-2">
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  inputMode="url"
                  autoCapitalize="none"
                  autoFocus
                  placeholder="@yourhandle or any link"
                  className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-accent"
                />
                <button disabled={busy} className="h-12 shrink-0 rounded-xl bg-accent px-4 font-semibold text-[#2b1200]">
                  {busy ? "…" : "Add"}
                </button>
              </div>
              <HandleChips value={url} onPick={(u) => addLink(null, u)} />
            </form>
          )}
          {err && <p className="mt-3 text-sm text-red-400">{err}</p>}
        </div>
      </div>
    </div>
  );
}

/** Studio that loads its own link cards, for places outside the card stack. */
export function StudioHost({
  open,
  onClose,
  card,
  roomName,
  onCard,
}: {
  open: boolean;
  onClose: () => void;
  card: Card;
  roomName: string;
  onCard: (c: Card) => void;
}) {
  const [links, setLinks] = useState<LinkCard[]>([]);
  useEffect(() => {
    if (!open) return;
    supabase
      .from("link_cards")
      .select("*")
      .eq("card_id", card.id)
      .order("created_at")
      .then(({ data }: { data: unknown }) => setLinks((data as LinkCard[]) ?? []));
  }, [open, card.id]);
  return <Studio open={open} onClose={onClose} card={card} links={links} roomName={roomName} onCard={onCard} onLinks={setLinks} />;
}
