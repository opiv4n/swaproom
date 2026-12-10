"use client";

import { useEffect, useRef, useState } from "react";
import { X, ArrowLeftRight, Check } from "lucide-react";
import BuilderCard from "./BuilderCard";
import LinkCards from "./LinkCards";
import { supabase, type Card } from "@/lib/swaproom";

export default function PeopleDeck({
  open,
  onClose,
  people,
  roomName,
  myId,
  walletIds,
  onSwap,
}: {
  open: boolean;
  onClose: () => void;
  people: Card[];
  roomName: string;
  myId: string | null;
  walletIds: Set<string>;
  onSwap: (c: Card) => void;
}) {
  const [projects, setProjects] = useState<Record<string, Card[]>>({});
  const [idx, setIdx] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  const list = people.filter((p) => p.id !== myId);

  useEffect(() => {
    if (!open || list.length === 0) return;
    supabase
      .from("cards")
      .select("*")
      .in("parent_id", list.map((p) => p.id))
      .then(({ data }: { data: unknown }) => {
        const m: Record<string, Card[]> = {};
        for (const c of (data as Card[]) ?? []) (m[c.parent_id!] ??= []).push(c);
        setProjects(m);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, people.length]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  function go(n: number) {
    const el = rail.current;
    if (!el) return;
    const next = Math.max(0, Math.min(list.length - 1, n));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  }

  const cur = list[idx];

  return (
    <div className="deck fixed inset-0 z-50 flex flex-col bg-[#09090b]">
      <div className="flex items-center gap-3 px-4 pb-2 pt-4">
        <div className="flex flex-1 gap-1">
          {list.map((p, i) => (
            <span key={p.id} className={`h-1 flex-1 rounded-full transition-colors ${i <= idx ? "bg-accent" : "bg-white/15"}`} />
          ))}
        </div>
        <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-white/10">
          <X size={18} />
        </button>
      </div>

      <div
        ref={rail}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIdx(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {list.length === 0 && (
          <div className="grid w-full shrink-0 place-items-center p-8 text-center text-muted">Nobody else here yet. Share the room QR.</div>
        )}
        {list.map((p, i) => (
          <section key={p.id} className="w-full shrink-0 snap-center overflow-y-auto px-4 pb-40 pt-2">
            <div className="mx-auto max-w-md">
              <BuilderCard card={p} roomName={roomName} swapped={walletIds.has(p.id)} onSwap={onSwap} big delay={0} />
              {(projects[p.id]?.length ?? 0) > 0 && (
                <>
                  <h3 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wider text-muted">
                    Their projects <span className="text-accent">· {projects[p.id].length}</span>
                  </h3>
                  <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
                    {projects[p.id].map((c) => (
                      <div key={c.id} className="w-[80%] shrink-0 snap-center">
                        <BuilderCard card={c} roomName={roomName} swapped onSwap={() => {}} />
                      </div>
                    ))}
                  </div>
                </>
              )}
              {Math.abs(i - idx) <= 1 && <LinkCards cardId={p.id} isMine={false} />}
            </div>
          </section>
        ))}
      </div>

      {cur && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center gap-5 bg-gradient-to-t from-[#09090b] via-[#09090b]/90 to-transparent pb-8 pt-16">
          <button
            onClick={() => go(idx + 1)}
            aria-label="Skip"
            className="pointer-events-auto grid h-16 w-16 place-items-center rounded-full border border-white/15 bg-[#151518] text-white transition active:scale-90"
          >
            <X size={26} />
          </button>
          <button
            onClick={() => {
              if (!walletIds.has(cur.id)) onSwap(cur);
              setTimeout(() => go(idx + 1), 500);
            }}
            aria-label="Swap"
            className="pointer-events-auto flex h-16 items-center gap-2 rounded-full bg-accent px-8 text-lg font-semibold text-[#2b1200] shadow-[0_10px_40px_-8px_rgba(255,138,31,0.6)] transition active:scale-95"
          >
            {walletIds.has(cur.id) ? <Check size={22} /> : <ArrowLeftRight size={22} />}
            {walletIds.has(cur.id) ? "Swapped · next" : `Swap with ${cur.name.split(" ")[0]}`}
          </button>
        </div>
      )}
    </div>
  );
}
