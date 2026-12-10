"use client";

import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeftRight, Check, Download, ExternalLink, RotateCw } from "lucide-react";
import {
  ARCHETYPES,
  RARITY_LABEL,
  THEMES,
  type Card,
  downloadVcf,
  rarity,
} from "@/lib/swaproom";

type Props = {
  card: Card;
  roomName: string;
  isMine?: boolean;
  swapped?: boolean;
  onSwap?: (card: Card) => void;
  big?: boolean;
  delay?: number;
};

const VIBE_STICKER: Record<string, string> = {
  techie: ">_ dev",
  creative: "make stuff",
  pink: "♡ soft",
  pixel: "1UP",
  anime: "✦ kawaii",
  cartoon: "POW!",
};

export function Avatar({ card, size = 64 }: { card: Card; size?: number }) {
  const t = THEMES[card.theme];
  if (card.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={card.avatar_url}
        alt=""
        width={size}
        height={size}
        className="rounded-2xl object-cover ring-1 ring-white/10"
        style={{ width: size, height: size }}
      />
    );
  }
  return <Sprite seed={card.name + card.id} color={t.color} size={size} />;
}

// Every name gets its own mirrored 5x5 sprite, like a tiny game character.
function Sprite({ seed, color, size }: { seed: string; color: string; size: number }) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const bits: boolean[] = [];
  for (let i = 0; i < 15; i++) bits.push(((h >>> i) & 1) === 1 || i === 7);
  const hue = (h >>> 16) % 360;
  const second = `oklch(0.78 0.15 ${hue})`;
  const cells: React.ReactNode[] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) {
      const col = x < 3 ? x : 4 - x;
      if (bits[y * 3 + col]) cells.push(<rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill={(x + y) % 3 === 0 ? second : color} />);
    }
  return (
    <svg
      viewBox="0 0 7 7"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className="sprite shrink-0 rounded-2xl"
      style={{ width: size, height: size, background: "#0c0c10" }}
      aria-hidden
    >
      {cells}
    </svg>
  );
}

export default function BuilderCard({ card, roomName, isMine, swapped, onSwap, big, delay = 0 }: Props) {
  const [flipped, setFlipped] = useState(false);
  const tiltRef = useRef<HTMLDivElement>(null);
  const r = rarity(card.swap_count);
  const t = THEMES[card.theme];
  const a = ARCHETYPES[card.archetype];
  const url = typeof window !== "undefined" ? `${window.location.origin}/c/${card.id}` : `/c/${card.id}`;

  function move(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || !tiltRef.current) return;
    const b = tiltRef.current.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width;
    const y = (e.clientY - b.top) / b.height;
    const s = tiltRef.current.style;
    s.setProperty("--ry", `${(x - 0.5) * 14}deg`);
    s.setProperty("--rx", `${(0.5 - y) * 12}deg`);
    s.setProperty("--gx", `${x * 100}%`);
    s.setProperty("--gy", `${y * 100}%`);
  }
  function leave() {
    const s = tiltRef.current?.style;
    if (!s) return;
    s.setProperty("--rx", "0deg");
    s.setProperty("--ry", "0deg");
    s.setProperty("--gx", "50%");
    s.setProperty("--gy", "30%");
  }
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const vibe = card.vibe ?? "classic";
  const face = `card-face grain vibe-${vibe} relative overflow-hidden rounded-[20.5px] bg-[#111114] p-5 flex flex-col`;
  const minH = big ? "min-h-[440px]" : "min-h-[360px]";

  return (
    <div
      ref={tiltRef}
      className="card-tilt anim-in w-full"
      style={{ animationDelay: `${delay}ms` }}
      onPointerMove={move}
      onPointerLeave={leave}
    >
      <div className="card-tilt-inner">
        <div className={`rarity rarity-${r}`}>
          <div
            className={`card-flip ${flipped ? "is-flipped" : ""} cursor-pointer`}
            onClick={() => setFlipped((f) => !f)}
            role="button"
            aria-label={`${card.name}'s card, tap to flip`}
          >
            {/* FRONT */}
            <div className={`${face} ${minH}`}>
              <div
                className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-20 blur-3xl"
                style={{ background: t.color }}
              />
              <div className="flex items-center justify-between text-xs">
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-medium">
                  {a.icon} {a.label}
                </span>
                {r !== "slate" && (
                  <span className="font-mono uppercase tracking-wider" style={{ color: r === "gold" ? "#F5D27A" : "#FF8A1F" }}>
                    {RARITY_LABEL[r]}
                  </span>
                )}
              </div>

              <div className="mt-6 flex items-center gap-4">
                <Avatar card={card} size={big ? 76 : 64} />
                <div className="min-w-0">
                  <h3 className={`${big ? "text-2xl" : "text-xl"} truncate font-semibold tracking-tight`}>
                    {card.name}
                  </h3>
                  {isMine ? (
                    <p className="mt-0.5 text-xs font-medium text-accent">Your card</p>
                  ) : card.open_to_collab ? (
                    <p className="mt-0.5 text-xs text-muted">Open to collab</p>
                  ) : null}
                </div>
              </div>

              <div className="mt-6 flex-1">
                <p className={`card-building ${big ? "text-xl" : "text-[17px]"} leading-snug text-zinc-100`}>
                  {card.building || "Something new, ask me"}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-3">
                <div className="shrink-0">
                  <p className="font-mono text-2xl font-semibold leading-none tabular-nums">{card.swap_count}</p>
                  <p className="mt-1 text-[11px] text-muted">{card.swap_count === 1 ? "swap" : "swaps"}</p>
                </div>
                {isMine ? (
                  <span className="ml-auto inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/10 px-4 text-sm text-muted">
                    <RotateCw size={15} /> Tap to flip
                  </span>
                ) : swapped ? (
                  <span className="ml-auto inline-flex h-12 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-4 text-sm font-medium text-accent">
                    <Check size={17} /> In your wallet
                  </span>
                ) : (
                  <button
                    onClick={(e) => {
                      stop(e);
                      onSwap?.(card);
                    }}
                    className="ml-auto inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-[#2b1200] transition active:scale-[0.97] sm:flex-none"
                  >
                    Swap Card <ArrowLeftRight size={17} />
                  </button>
                )}
              </div>
              {vibe !== "classic" && <span className="vibe-sticker">{VIBE_STICKER[vibe]}</span>}
              <div className="glare" />
              {r === "gold" && <div className="foil" />}
            </div>

            {/* BACK */}
            <div className={`${face} card-back`}>
              <div className="flex items-center justify-between">
                <p className="font-semibold">{card.name}</p>
                <span className="text-xs text-muted">tap to flip back</span>
              </div>
              <div className="mt-4 flex gap-4">
                <div className="rounded-xl bg-white p-2">
                  <QRCodeSVG value={url} size={big ? 120 : 96} level="M" />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  {card.looking_for && (
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Looking for</p>
                      <p className="mt-1 inline-block rounded-full bg-accent/10 px-2.5 py-1 text-[13px] font-medium text-accent">
                        {card.looking_for}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {card.x_handle && (
                      <a onClick={stop} target="_blank" rel="noreferrer" href={`https://x.com/${card.x_handle}`} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:bg-white/5">
                        X @{card.x_handle}
                      </a>
                    )}
                    {card.github && (
                      <a onClick={stop} target="_blank" rel="noreferrer" href={`https://github.com/${card.github}`} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:bg-white/5">
                        GitHub
                      </a>
                    )}
                    {card.linkedin && (
                      <a onClick={stop} target="_blank" rel="noreferrer" href={`https://www.linkedin.com/in/${card.linkedin}`} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:bg-white/5">
                        LinkedIn
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-auto space-y-2 pt-4">
                {card.project_url && (
                  <a
                    onClick={stop}
                    href={card.project_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-medium hover:bg-white/5"
                  >
                    Open project <ExternalLink size={15} />
                  </a>
                )}
                <button
                  onClick={(e) => {
                    stop(e);
                    downloadVcf(card, roomName);
                  }}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-black active:scale-[0.98]"
                >
                  <Download size={16} /> Save contact (.vcf)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
