import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost:54321",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "missing-key",
  // No accounts in this app: skip session setup so the first query never waits on it.
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      // no-wait lock: the browser lock could stall the first query for ~5s
      lock: async <R,>(_name: string, _timeout: number, fn: () => Promise<R>) => fn(),
    },
  },
);

export type Archetype = "builder" | "founder" | "designer" | "ai";
export type Theme = "emerald" | "cobalt" | "amber" | "obsidian";
export type Vibe = "classic" | "techie" | "creative" | "pink" | "pixel" | "anime" | "cartoon";
export const VIBES: Record<Vibe, { label: string; swatch: string }> = {
  classic: { label: "Classic", swatch: "#111114" },
  techie: { label: "Techie", swatch: "linear-gradient(135deg,#03140a,#0bff7a)" },
  creative: { label: "Creative", swatch: "linear-gradient(135deg,#f4efe6,#ff5a36)" },
  pink: { label: "Soft pink", swatch: "linear-gradient(135deg,#ffd6e8,#ff6fae)" },
  pixel: { label: "Pixel", swatch: "linear-gradient(135deg,#1a1c2c,#ff004d)" },
  anime: { label: "Anime", swatch: "linear-gradient(135deg,#9fd3ff,#ffc2e2)" },
  cartoon: { label: "Cartoon", swatch: "linear-gradient(135deg,#ffde59,#111)" },
};

export type Room = { slug: string; name: string; location: string | null; created_at: string };

export type Card = {
  id: string;
  room_slug: string;
  name: string;
  archetype: Archetype;
  building: string | null;
  project_url: string | null;
  x_handle: string | null;
  github: string | null;
  linkedin: string | null;
  looking_for: string | null;
  theme: Theme;
  vibe?: Vibe;
  parent_id?: string | null;
  slide_styles?: Record<string, string>;
  avatar_url: string | null;
  open_to_collab: boolean;
  swap_count: number;
  created_at: string;
};

export type Swap = { id: string; room_slug: string; from_card: string; to_card: string; created_at: string; waved_at?: string | null };

export const ARCHETYPES: Record<Archetype, { label: string; icon: string }> = {
  builder: { label: "Builder", icon: "⚡" },
  founder: { label: "Founder", icon: "🚀" },
  designer: { label: "Designer", icon: "🎨" },
  ai: { label: "AI Hacker", icon: "🤖" },
};

export const THEMES: Record<Theme, { label: string; color: string; ink: string }> = {
  emerald: { label: "Signal", color: "#FF8A1F", ink: "#2b1200" },
  cobalt: { label: "Cobalt", color: "#4C8DFF", ink: "#050d1f" },
  amber: { label: "Amber", color: "#F5B23D", ink: "#1a1003" },
  obsidian: { label: "Obsidian", color: "#D4D4D8", ink: "#0b0b0d" },
};

export const LOOKING_FOR = ["Co-founder", "Beta users", "Feedback", "Hiring", "A job", "Just vibes"];

export type Rarity = "slate" | "emerald" | "gold";
export function rarity(n: number): Rarity {
  if (n >= 5) return "gold";
  if (n >= 2) return "emerald";
  return "slate";
}
export const RARITY_LABEL: Record<Rarity, string> = {
  slate: "Slate",
  emerald: "Emerald Pulse",
  gold: "Holo Gold",
};

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "space"
  );
}

export function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export const myCardKey = (slug: string) => `swaproom:card:${slug}`;
export function getMyCardId(slug: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(myCardKey(slug));
}
export function setMyCardId(slug: string, id: string) {
  localStorage.setItem(myCardKey(slug), id);
}

export function cleanHandle(h: string | null) {
  if (!h) return null;
  const t = h.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?[^/]+\//, "").replace(/\/$/, "");
  return t || null;
}

export function normalizeUrl(u: string | null) {
  if (!u) return null;
  const t = u.trim();
  if (!t) return null;
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export function vcard(card: Card, roomName: string, origin: string) {
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${esc(card.name)}`,
    `N:${esc(card.name.split(" ").slice(1).join(" "))};${esc(card.name.split(" ")[0])};;;`,
    `TITLE:${esc(ARCHETYPES[card.archetype].label)}`,
    `NOTE:${esc(`Met at ${roomName} via SupaSwap.${card.building ? ` Building: ${card.building}.` : ""}${card.looking_for ? ` Looking for: ${card.looking_for}.` : ""}`)}`,
  ];
  if (card.project_url) lines.push(`URL:${card.project_url}`);
  if (card.github) lines.push(`URL;TYPE=GitHub:https://github.com/${card.github}`);
  if (card.x_handle) lines.push(`URL;TYPE=X:https://x.com/${card.x_handle}`);
  if (card.linkedin) lines.push(`URL;TYPE=LinkedIn:https://www.linkedin.com/in/${card.linkedin}`);
  lines.push(`URL;TYPE=SupaSwap:${origin}/c/${card.id}`, "END:VCARD");
  return lines.join("\r\n");
}

export function downloadVcf(card: Card, roomName: string) {
  const blob = new Blob([vcard(card, roomName, window.location.origin)], { type: "text/vcard" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${slugify(card.name)}.vcf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function shareLink(url: string, title: string) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}

export async function burst() {
  const confetti = (await import("canvas-confetti")).default;
  const colors = ["#FF8A1F", "#ffffff", "#F0C674"];
  confetti({ particleCount: 90, spread: 75, origin: { y: 0.7 }, colors, disableForReducedMotion: true });
}

// crypto.randomUUID only exists on https/localhost; phones on Wi-Fi http need a fallback
export function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Shrink a phone photo/selfie to max 720px JPEG so it uploads fast. Falls back to the original. */
export async function shrinkImage(f: File, max = 720): Promise<File> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}
