"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Copy, Download, Plus, Search, Share2, X } from "lucide-react";
import BuilderCard, { Avatar } from "./BuilderCard";
import { linkKind } from "./LinkCards";
import HandleChips from "./HandleChips";
import {
  ARCHETYPES,
  LOOKING_FOR,
  THEMES,
  type Archetype,
  type Card,
  type Room,
  type Theme,
  cleanHandle,
  downloadVcf,
  normalizeUrl,
  shareLink,
  slugify,
  supabase,
  uid,
  VIBES,
  type Vibe, shrinkImage, type Swap } from "@/lib/swaproom";

export function Sheet({
  open,
  onClose,
  children,
  title,
  light,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  light?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`sheet pb-safe relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border sm:max-w-md sm:rounded-3xl ${
          light ? "border-zinc-200 bg-white text-black" : "border-line bg-[#0e0e11]"
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 pb-2 pt-4" style={{ background: "inherit" }}>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Close" className={`grid h-10 w-10 place-items-center rounded-full ${light ? "hover:bg-black/5" : "hover:bg-white/5"}`}>
            <X size={20} />
          </button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- 10-second card creator ---------------- */
export function CardCreator({
  open,
  onClose,
  room,
  onCreated,
  swapTargetName,
  initialLink,
  parentId,
}: {
  open: boolean;
  onClose: () => void;
  room: Room;
  onCreated: (c: Card) => void;
  swapTargetName?: string | null;
  initialLink?: string;
  parentId?: string;
}) {
  const [name, setName] = useState("");
  const [archetype, setArchetype] = useState<Archetype>("builder");
  const [building, setBuilding] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [social, setSocial] = useState("");
  const [socialKind, setSocialKind] = useState<"x" | "github" | "linkedin">("x");
  const [lookingFor, setLookingFor] = useState(LOOKING_FOR[2]);
  const [theme, setTheme] = useState<Theme>("emerald");
  const [vibe, setVibe] = useState<Vibe>("classic");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [magic, setMagic] = useState("");
  const [magicState, setMagicState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  const [remoteAvatar, setRemoteAvatar] = useState<string | null>(null);

  async function autofill(raw: string) {
    const v = raw.trim();
    if (!v.includes(".")) return;
    setMagicState("busy");
    try {
      const p = await fetch(`/api/profile?url=${encodeURIComponent(v)}`).then((r) => r.json());
      if (p.name) setName(String(p.name).slice(0, 40));
      if (p.bio) setBuilding(String(p.bio).slice(0, 90));
      if (p.avatar) setRemoteAvatar(p.avatar);
      if (p.kind === "github" || p.kind === "linkedin" || p.kind === "x") {
        setSocialKind(p.kind);
        setSocial(p.handle ?? "");
      }
      if (p.kind === "github") setArchetype("builder");
      if (p.site) setProjectUrl(p.site);
      setMagicState(p.name ? "done" : "fail");
    } catch {
      setMagicState("fail");
    }
  }
  useEffect(() => {
    if (open && initialLink) {
      setMagic(initialLink);
      autofill(initialLink);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialLink]);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      let avatar_url: string | null = remoteAvatar;
      if (file) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase().slice(0, 5);
        const path = `${room.slug}/${uid()}.${ext}`;
        const up = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
        if (!up.error) avatar_url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const h = cleanHandle(social);
      const { data, error } = await supabase
        .from("cards")
        .insert({
          room_slug: room.slug,
          name: name.trim().slice(0, 40),
          archetype,
          building: building.trim().slice(0, 90) || null,
          project_url: normalizeUrl(projectUrl),
          x_handle: socialKind === "x" ? h : null,
          github: socialKind === "github" ? h : null,
          linkedin: socialKind === "linkedin" ? h : null,
          looking_for: lookingFor,
          theme,
          vibe,
          parent_id: parentId ?? null,
          avatar_url,
          open_to_collab: true,
        })
        .select()
        .single();
      if (error) throw error;
      if (magic.trim().includes(".")) {
        const url = normalizeUrl(magic.trim());
        if (url) await supabase.from("link_cards").insert({ card_id: (data as Card).id, url, kind: linkKind(url) });
      }
      onCreated(data as Card);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save your card. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-base outline-none placeholder:text-zinc-600 focus:border-accent/60";

  return (
    <Sheet open={open} onClose={onClose} title={parentId ? "New project card" : swapTargetName ? `Drop your card to swap with ${swapTargetName}` : "Drop your card"}>
      <form onSubmit={submit} className="space-y-4">
        <div className="magic-box rounded-2xl border border-accent/40 bg-accent/5 p-3">
          <p className="mb-2 text-sm font-semibold">{parentId ? "Paste the project link. We fill in the rest." : "Paste one link. We fill in the rest."}</p>
          <div className="flex gap-2">
            <input
              autoFocus
              inputMode="url"
              autoCapitalize="none"
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-base outline-none placeholder:text-zinc-600 focus:border-accent/60"
              placeholder={parentId ? "Project site or GitHub repo" : "@yourhandle or any link"}
              value={magic}
              onChange={(e) => {
                setMagic(e.target.value);
                setMagicState("idle");
              }}
              onPaste={(e) => {
                const t = e.clipboardData.getData("text");
                setTimeout(() => autofill(t), 0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  autofill(magic);
                }
              }}
            />
            <button
              type="button"
              onClick={() => autofill(magic)}
              className="h-12 shrink-0 rounded-xl bg-accent px-4 font-semibold text-[#2b1200] active:scale-[0.97]"
            >
              {magicState === "busy" ? "Filling\u2026" : "Fill"}
            </button>
          </div>
          <HandleChips
            value={magic}
            onPick={(u) => {
              setMagic(u);
              autofill(u);
            }}
          />
          <p className="mt-2 text-xs text-muted">
            {magicState === "done"
              ? "Filled in. Check it below and fix anything."
              : magicState === "fail"
                ? "Couldn't read that page. Type your name below."
                : "It also becomes your first link card. Or skip it and type below."}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="relative grid h-16 w-16 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed border-white/20 text-muted hover:border-accent/60">
            {preview || remoteAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview ?? remoteAvatar ?? ""} alt="" className="h-full w-full object-cover" />
            ) : (
              <Camera size={20} />
            )}
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; setFile(f ? await shrinkImage(f) : null); }} />
          </label>
          <input required maxLength={40} className={input} placeholder={parentId ? "Project name" : "Your name"} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {!parentId && (
          <label className="-mt-1 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 text-sm font-semibold text-accent active:scale-[0.98]">
            📸 {preview ? "Retake selfie" : "Snap a quick selfie"}
            <input
              type="file"
              accept="image/*"
              capture="user"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setFile(await shrinkImage(f));
              }}
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(ARCHETYPES) as Archetype[]).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => setArchetype(k)}
              className={`h-12 rounded-xl border text-[15px] font-medium transition ${
                archetype === k ? "border-accent bg-accent/10 text-white" : "border-line bg-surface text-zinc-400"
              }`}
            >
              {ARCHETYPES[k].icon} {ARCHETYPES[k].label}
            </button>
          ))}
        </div>

        <input maxLength={90} className={input} placeholder={parentId ? "What it does (1 line)" : "What are you building? (1 line)"} value={building} onChange={(e) => setBuilding(e.target.value)} />

        <div>
          <p className="mb-2 text-xs text-muted">Looking for</p>
          <div className="flex flex-wrap gap-2">
            {LOOKING_FOR.map((l) => (
              <button
                type="button"
                key={l}
                onClick={() => setLookingFor(l)}
                className={`h-10 rounded-full border px-3.5 text-sm ${lookingFor === l ? "border-accent bg-accent/10 text-accent" : "border-line text-zinc-400"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(Object.keys(THEMES) as Theme[]).map((k) => (
            <button
              type="button"
              key={k}
              aria-label={THEMES[k].label}
              onClick={() => setTheme(k)}
              className={`h-10 w-10 rounded-full ring-offset-2 ring-offset-[#0e0e11] ${theme === k ? "ring-2 ring-white" : ""}`}
              style={{ background: THEMES[k].color }}
            />
          ))}
          <span className="ml-2 text-sm text-muted">{THEMES[theme].label}</span>
        </div>

        <div>
          <p className="mb-2 text-sm text-muted">Your vibe</p>
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(VIBES) as Vibe[]).map((k) => (
              <button
                type="button"
                key={k}
                onClick={() => setVibe(k)}
                className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[11px] font-medium ${vibe === k ? "border-white bg-white/10" : "border-line"}`}
              >
                <span className="h-8 w-full rounded-lg" style={{ background: VIBES[k].swatch }} />
                {VIBES[k].label}
              </button>
            ))}
          </div>
        </div>

        {more ? (
          <div className="space-y-3">
            <input className={input} inputMode="url" placeholder="Project URL (optional)" value={projectUrl} onChange={(e) => setProjectUrl(e.target.value)} />
            <div className="flex gap-2">
              <select value={socialKind} onChange={(e) => setSocialKind(e.target.value as "x" | "github" | "linkedin")} className="h-12 rounded-xl border border-line bg-surface px-3">
                <option value="x">X</option>
                <option value="github">GitHub</option>
                <option value="linkedin">LinkedIn</option>
              </select>
              <input className={input} placeholder="handle (optional)" autoCapitalize="none" value={social} onChange={(e) => setSocial(e.target.value)} />
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setMore(true)} className="text-sm text-muted underline-offset-4 hover:underline">
            + Add project link & socials
          </button>
        )}

        {err && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}

        <button
          disabled={busy || !name.trim()}
          className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-[#2b1200] transition active:scale-[0.98] disabled:opacity-40"
        >
          {busy ? "Minting…" : parentId ? "Add project card" : swapTargetName ? "Mint card & swap" : "Mint my card"}
        </button>
        <p className="text-center text-xs text-muted">No sign-up. Your card lives in this space for everyone here.</p>
      </form>
    </Sheet>
  );
}

/* ---------------- QR (white so phones scan in a dark room) ---------------- */
export function QrSheet({ open, onClose, url, title, sub, onDesign }: { open: boolean; onClose: () => void; url: string; title: string; sub?: string; onDesign?: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title={title} light>
      <div className="flex flex-col items-center">
        <div className="w-full max-w-[340px] rounded-3xl bg-white p-3">
          <QRCodeSVG value={url} level="M" marginSize={2} style={{ width: "100%", height: "auto" }} />
        </div>
        {sub && <p className="mt-3 text-center text-[15px] text-zinc-600">{sub}</p>}
        <p className="mt-1 break-all text-center font-mono text-xs text-zinc-500">{url.replace(/^https?:\/\//, "")}</p>
        <div className="mt-5 grid w-full grid-cols-2 gap-2">
          <button
            onClick={async () => setMsg((await shareLink(url, title)) === "copied" ? "Link copied" : null)}
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-black text-sm font-semibold text-white"
          >
            <Share2 size={16} /> Share
          </button>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(url);
              setMsg("Link copied");
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border border-zinc-300 text-sm font-semibold"
          >
            <Copy size={16} /> Copy link
          </button>
        </div>
        {msg && <p className="mt-2 text-sm text-emerald-700">{msg}</p>}
        {onDesign && (
          <button
            onClick={onDesign}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold"
            style={{ background: "#FF8A1F", color: "#2b1200" }}
          >
            🎨 Design my cards
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------------- Space switcher + start a new space ---------------- */
const CITIES = ["Toronto", "Vancouver", "Montr\u00e9al", "New York", "London", "Online"];
const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
function cityOf(r: Room) {
  const l = norm(r.location ?? "");
  return CITIES.find((c) => l.includes(norm(c))) ?? "Toronto";
}
function spaceEmoji(name: string) {
  const n = name.toLowerCase();
  if (/coffee|caf|latte|espresso/.test(n)) return "\u2615";
  if (/librar|study|book|read/.test(n)) return "\ud83d\udcda";
  if (/run|gym|climb|yoga|fit/.test(n)) return "\ud83c\udfc3";
  if (/hack|code|dev|night|build/.test(n)) return "\ud83d\udcbb";
  if (/market|shop/.test(n)) return "\ud83d\udecd\ufe0f";
  if (/park|garden/.test(n)) return "\ud83c\udf33";
  if (/music|dj|jam/.test(n)) return "\ud83c\udfa7";
  if (/art|design|draw/.test(n)) return "\ud83c\udfa8";
  return "\ud83d\udccd";
}

export function SpaceSwitcher({ open, onClose, current }: { open: boolean; onClose: () => void; current: string }) {
  const router = useRouter();
  const [rooms, setRooms] = useState<(Room & { count: number })[]>([]);
  const [city, setCity] = useState("Toronto");
  const [name, setName] = useState("");
  const [loc, setLoc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [{ data: rs }, { data: cs }] = await Promise.all([
        supabase.from("rooms").select("*").order("created_at", { ascending: true }).limit(200),
        supabase.from("cards").select("room_slug").is("parent_id", null).limit(5000),
      ]);
      const counts: Record<string, number> = {};
      (cs ?? []).forEach((c: { room_slug: string }) => (counts[c.room_slug] = (counts[c.room_slug] ?? 0) + 1));
      setRooms(((rs ?? []) as Room[]).map((r) => ({ ...r, count: counts[r.slug] ?? 0 })).sort((a, b) => b.count - a.count));
    })();
  }, [open]);

  const inCity = rooms.filter((r) => cityOf(r) === city);
  const cityCount = (c: string) => rooms.filter((r) => cityOf(r) === c).reduce((n, r) => n + r.count, 0);
  const q = norm(name);
  const similar = q.length >= 3 ? inCity.filter((r) => norm(r.name).includes(q) || q.includes(norm(r.name))) : [];
  const exact = inCity.find((r) => norm(r.name) === q);

  function go(slug: string) {
    onClose();
    router.push(`/room/${slug}`);
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (exact) return setErr(`"${exact.name}" already exists here. Join it instead.`);
    setBusy(true);
    setErr(null);
    const location = loc.trim() ? `${loc.trim().slice(0, 40)}, ${city}` : city;
    let slug = slugify(`${name}${city === "Toronto" ? "" : `-${city}`}`);
    for (let i = 0; i < 3; i++) {
      const { error } = await supabase.from("rooms").insert({ slug, name: name.trim().slice(0, 50), location });
      if (!error) {
        onClose();
        router.push(`/room/${slug}?qr=1`);
        return;
      }
      slug = `${slugify(name).slice(0, 26)}-${Math.random().toString(36).slice(2, 6)}`;
    }
    setBusy(false);
    setErr("Could not create that space. Try another name.");
  }

  return (
    <Sheet open={open} onClose={onClose} title="Pick your city">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {CITIES.map((c) => (
          <button
            key={c}
            onClick={() => {
              setCity(c);
              setErr(null);
            }}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition active:scale-95 ${
              c === city ? "border-accent bg-accent text-[#2b1200]" : "border-line bg-surface text-muted hover:text-white"
            }`}
          >
            {c}
            {cityCount(c) > 0 && <span className="ml-1.5 font-mono text-xs opacity-70">{cityCount(c)}</span>}
          </button>
        ))}
      </div>

      <div className="city-hero mt-4 overflow-hidden rounded-3xl border border-line p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted">Live spaces in</p>
        <h3 key={city} className="mt-1 text-5xl font-black tracking-tight" aria-label={city}>
          {[...city].map((ch, i) => (
            <span key={i} className="city-letter" style={{ animationDelay: `${i * 35}ms` }} aria-hidden>
              {ch === " " ? "\u00a0" : ch}
            </span>
          ))}
        </h3>
        <p className="mt-2 text-sm text-muted">Run by the people here. Cafés, libraries, clubs, events. Anyone can start one.</p>
      </div>

      <div key={city} className="mt-4 grid grid-cols-2 gap-2.5">
        {inCity.map((r, i) => (
          <button
            key={r.slug}
            onClick={() => go(r.slug)}
            className={`space-tile relative flex min-h-[118px] flex-col items-start rounded-2xl border p-3.5 text-left transition active:scale-[0.97] sm:hover:-translate-y-0.5 ${
              r.slug === current ? "border-accent/60 bg-accent/10" : "border-line bg-surface hover:border-white/20"
            }`}
            style={{ animationDelay: `${80 + i * 45}ms` }}
          >
            <span className="space-emoji text-3xl" style={{ animationDelay: `${i * 300}ms` }}>{spaceEmoji(r.name)}</span>
            <span className="mt-auto block w-full truncate pt-2 text-sm font-semibold">{r.name}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted">
              {r.count > 0 && <span className="live-dot h-1.5 w-1.5 rounded-full bg-accent" />}
              {r.count} {r.count === 1 ? "card" : "cards"}
              {r.slug === current && <span className="text-accent">· you&apos;re here</span>}
            </span>
          </button>
        ))}
        {!inCity.length && (
          <p className="col-span-2 rounded-2xl border border-dashed border-line py-6 text-center text-sm text-muted">
            {rooms.length ? `No spaces in ${city} yet. Be the first.` : "Loading spaces\u2026"}
          </p>
        )}
      </div>

      <form onSubmit={create} className="mt-5 rounded-2xl border border-line p-4">
        <p className="mb-3 text-sm font-medium">Start a space in {city}</p>
        <div className="space-y-2">
          <input
            required
            maxLength={50}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErr(null);
            }}
            placeholder="Space name, like Friday Run Club"
            className="h-12 w-full rounded-xl border border-line bg-surface px-3.5 outline-none focus:border-accent/60"
          />
          {similar.length > 0 && (
            <div className="anim-in rounded-xl border border-accent/40 bg-accent/10 p-3">
              <p className="text-xs font-medium text-accent">{exact ? "This space already exists" : "Similar spaces already here"}</p>
              <div className="mt-2 space-y-1.5">
                {similar.slice(0, 3).map((r) => (
                  <button
                    type="button"
                    key={r.slug}
                    onClick={() => go(r.slug)}
                    className="flex w-full items-center justify-between rounded-lg bg-black/30 px-3 py-2 text-left text-sm"
                  >
                    <span className="truncate">{spaceEmoji(r.name)} {r.name}</span>
                    <span className="ml-2 shrink-0 font-semibold text-accent">Join →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <input maxLength={40} value={loc} onChange={(e) => setLoc(e.target.value)} placeholder={`Where in ${city}? (optional)`} className="h-12 w-full rounded-xl border border-line bg-surface px-3.5 outline-none focus:border-accent/60" />
          <button disabled={busy || !name.trim() || !!exact} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-[#2b1200] disabled:opacity-40">
            <Plus size={18} /> {busy ? "Creating\u2026" : exact ? "Already exists, join it above" : "Create and show QR"}
          </button>
        </div>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
        <p className="mt-2 text-xs text-muted">No host, no approval. Anyone who scans can join.</p>
      </form>
    </Sheet>
  );
}

/* ---------------- Wallet ---------------- */
export function WalletSheet({ open, onClose, cards, roomName }: { open: boolean; onClose: () => void; cards: Card[]; roomName: string }) {
  const [q, setQ] = useState("");
  const [view, setView] = useState<Card | null>(null);
  const list = cards.filter((c) => `${c.name} ${c.building ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Sheet open={open} onClose={() => { setView(null); onClose(); }} title={view ? view.name : `My wallet (${cards.length})`}>
      {view ? (
        <div>
          <BuilderCard card={view} roomName={roomName} swapped />
          <button onClick={() => setView(null)} className="mt-3 h-12 w-full rounded-xl border border-line text-sm">Back to wallet</button>
        </div>
      ) : cards.length === 0 ? (
        <p className="py-10 text-center text-muted">No swaps yet. Tap “Swap Card” on someone in the room.</p>
      ) : (
        <>
          <label className="mb-3 flex h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3.5">
            <Search size={16} className="text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="w-full bg-transparent outline-none" />
          </label>
          <div className="space-y-2">
            {list.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                <button onClick={() => setView(c)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar card={c} size={44} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted">📍 Met at {roomName}</span>
                  </span>
                </button>
                <button onClick={() => downloadVcf(c, roomName)} aria-label={`Save ${c.name} to contacts`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-white/5">
                  <Download size={17} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

/* ---------------- Inbox: cards people sent you ---------------- */
function ago(t: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(t).getTime()) / 1000));
  return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
}
export function InboxSheet({
  open,
  onClose,
  items,
  roomName,
  onWave,
}: {
  open: boolean;
  onClose: () => void;
  items: { swap: Swap; card: Card }[];
  roomName: string;
  onWave: (s: Swap) => void;
}) {
  const [view, setView] = useState<Card | null>(null);
  return (
    <Sheet open={open} onClose={() => { setView(null); onClose(); }} title={view ? view.name : `Inbox (${items.length})`}>
      {view ? (
        <div>
          <BuilderCard card={view} roomName={roomName} swapped />
          <button onClick={() => setView(null)} className="mt-3 h-12 w-full rounded-xl border border-line text-sm">Back to inbox</button>
        </div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-muted">No cards yet. When someone sends you their card, it lands here.</p>
      ) : (
        <div className="space-y-2">
          {items.map(({ swap, card }) => (
            <div key={swap.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <button onClick={() => setView(card)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar card={card} size={44} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{card.name}</span>
                  <span className="block truncate text-xs text-muted">sent you their card · {ago(swap.created_at)}</span>
                </span>
              </button>
              {swap.waved_at ? (
                <span className="shrink-0 text-xs text-muted">Waved 👋</span>
              ) : (
                <button
                  onClick={() => onWave(swap)}
                  className="h-10 shrink-0 rounded-xl bg-accent px-3 text-sm font-semibold text-[#2b1200] active:scale-95"
                >
                  👋 Wave back
                </button>
              )}
              <button onClick={() => downloadVcf(card, roomName)} aria-label={`Save ${card.name} to contacts`} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line">
                <Download size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
