"use client";

/** Typed "@you" or "you" (no dot)? Offer one-tap buttons that turn it into a real profile link. */
const NETS = [
  { label: "Instagram", url: (h: string) => `https://instagram.com/${h}`, bg: "linear-gradient(45deg,#f58529,#dd2a7b,#8134af)" },
  { label: "X", url: (h: string) => `https://x.com/${h}`, bg: "#000" },
  { label: "TikTok", url: (h: string) => `https://tiktok.com/@${h}`, bg: "#111" },
  { label: "GitHub", url: (h: string) => `https://github.com/${h}`, bg: "#24292f" },
  { label: "LinkedIn", url: (h: string) => `https://linkedin.com/in/${h}`, bg: "#0A66C2" },
];

export function handleOf(v: string): string | null {
  const t = v.trim();
  if (/^@[\w.]{2,30}$/.test(t)) return t.slice(1);
  if (/^[\w]{2,30}$/.test(t)) return t;
  return null;
}

export default function HandleChips({ value, onPick }: { value: string; onPick: (url: string) => void }) {
  const h = handleOf(value);
  if (!h) return null;
  return (
    <div className="mt-2">
      <p className="mb-1.5 text-xs text-muted">@{h} on…</p>
      <div className="flex flex-wrap gap-1.5">
        {NETS.map((n) => (
          <button
            key={n.label}
            type="button"
            onClick={() => onPick(n.url(h))}
            className="h-10 rounded-full px-4 text-sm font-semibold text-white ring-1 ring-white/20 active:scale-95"
            style={{ background: n.bg }}
          >
            {n.label}
          </button>
        ))}
      </div>
    </div>
  );
}
