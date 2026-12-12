"use client";

import { useState, useEffect } from "react";
import { RoomDocument } from "@/types/game";
import { submitKeepOrCutChoice } from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";

interface KeepOrCutViewProps {
  room: RoomDocument;
  currentPlayerId: string;
  onRoomMutated: (next: RoomDocument) => void;
}

export function KeepOrCutView({ room, currentPlayerId, onRoomMutated }: KeepOrCutViewProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [slideChoice, setSlideChoice] = useState<"keep" | "cut" | null>(null);
  const [prevIndex, setPrevIndex] = useState(room.currentItemIndex);

  const players = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const me = room.players[currentPlayerId];
  const currentItem = room.pool[room.currentItemIndex];
  const nextItem = room.pool[room.currentItemIndex + 1];

  useEffect(() => {
    if (room.currentItemIndex !== prevIndex) {
      setSlideChoice(null);
      setPrevIndex(room.currentItemIndex);
    }
  }, [room.currentItemIndex, prevIndex]);

  if (!currentItem || !me) return null;

  const myDecision = me.decisions[currentItem.id];
  const isLocked = Boolean(myDecision || me.hasActedCurrentTurn);
  const canKeep = !busy && !isLocked && me.keepsRemaining > 0;
  const canCut = !busy && !isLocked && me.cutsRemaining > 0;

  const handleChoice = async (choice: "keep" | "cut") => {
    setBusy(true);
    setErr(null);
    setSlideChoice(choice);
    try {
      const next = await mutateRoom(room.code, (r) => submitKeepOrCutChoice(r, currentPlayerId, choice));
      onRoomMutated(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not lock choice");
      setSlideChoice(null);
    } finally {
      setBusy(false);
    }
  };

  const myKeptItems = Object.entries(me.decisions)
    .filter(([_, d]) => d.choice === "keep")
    .map(([id]) => room.pool.find((item) => item.id === id))
    .filter(Boolean);

  const totalCards = room.pool.length;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-48 space-y-5 overflow-x-hidden">
      {/* Player Quotas Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {players.map((p) => {
          const locked = p.hasActedCurrentTurn || Boolean(p.decisions[currentItem.id]);
          return (
            <div key={p.id} className="liquid-pill px-3.5 py-2 flex items-center gap-2.5 shrink-0">
              <span className="text-lg">{p.avatar}</span>
              <div className="text-xs leading-tight">
                <p className="font-bold flex items-center gap-1.5">
                  {p.name}
                  <span className={`w-2 h-2 rounded-full ${locked ? "bg-emerald-400" : "bg-amber-400"}`} />
                </p>
                <p className="opacity-80">
                  {p.keepsRemaining} Keep · {p.cutsRemaining} Cut
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3D Stack of Cards */}
      <div className="relative h-[320px] sm:h-[340px] flex items-center justify-center pt-2">
        {/* Layered background cards */}
        {nextItem && (
          <div className="absolute top-4 w-[92%] h-[280px] sm:h-[300px] liquid-card opacity-30 scale-[0.95] translate-y-3 pointer-events-none blur-[0.5px]" />
        )}
        {room.pool.length > room.currentItemIndex + 2 && (
          <div className="absolute top-6 w-[86%] h-[280px] sm:h-[300px] liquid-card opacity-15 scale-[0.90] translate-y-6 pointer-events-none blur-[1px]" />
        )}

        {/* Top active card */}
        <div
          className={`absolute top-0 w-full h-[300px] sm:h-[320px] liquid-card liquid-tint-keepcut p-5 sm:p-6 flex flex-col justify-between transition-all duration-300 ease-out ${
            slideChoice === "keep"
              ? "translate-x-[120%] rotate-12 opacity-0 pointer-events-none"
              : slideChoice === "cut"
              ? "-translate-x-[120%] -rotate-12 opacity-0 pointer-events-none"
              : "translate-x-0 rotate-0 opacity-100"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="liquid-pill px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              Card {room.currentItemIndex + 1} of {totalCards}
            </span>
            <span className="liquid-pill px-3 py-1 text-xs font-semibold backdrop-blur-md">
              {room.pool.length - room.currentItemIndex - 1} left in deck
            </span>
          </div>

          <div className="space-y-1.5 py-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight line-clamp-2">{currentItem.title}</h1>
            <p className="text-sm sm:text-base opacity-85 font-medium line-clamp-1">{currentItem.subtitle}</p>
            {currentItem.contextTag && (
              <span className="inline-block liquid-pill px-2.5 py-0.5 text-[11px] mt-1 font-semibold">{currentItem.contextTag}</span>
            )}
          </div>

          {myDecision ? (
            <div className="liquid-panel p-3 text-center">
              <p className="text-xs font-bold">
                You chose:{" "}
                <span className={myDecision.choice === "keep" ? "text-[var(--accent-keep)]" : "text-[var(--accent-cut)]"}>
                  {myDecision.choice.toUpperCase()}
                </span>
                {myDecision.autoAssigned && " (Auto)"}
              </p>
              <p className="text-[10px] opacity-70">Waiting for players...</p>
            </div>
          ) : (
            <div className="liquid-panel p-3 text-center text-xs opacity-75">
              Decide: Keep in your Hand, or Cut from the game?
            </div>
          )}
        </div>
      </div>

      {err && <p className="text-xs text-center font-semibold text-[#FF453A]">{err}</p>}

      {/* Your Kept Hand Collection */}
      {myKeptItems.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider opacity-70">Your Kept Collection</h3>
          <div className="grid grid-cols-2 gap-2">
            {myKeptItems.map((item) => item && (
              <div
                key={item.id}
                className="liquid-panel p-3 text-xs border border-[var(--accent-keep)]/30 animate-fade-in"
              >
                <p className="font-extrabold text-[var(--accent-keep)] line-clamp-1">{item.title}</p>
                <p className="opacity-80 truncate">{item.subtitle}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Floating Action Dock */}
      {!isLocked && (
        <div className="fixed bottom-3 inset-x-4 max-w-2xl mx-auto z-30">
          <div className="liquid-dock pb-safe-dock p-3 flex gap-3">
            <button
              type="button"
              disabled={!canCut}
              onClick={() => handleChoice("cut")}
              className="spring-tap flex-1 py-3.5 rounded-full font-bold text-sm bg-[var(--accent-cut)] text-white disabled:opacity-40"
            >
              CUT ({me.cutsRemaining})
            </button>
            <button
              type="button"
              disabled={!canKeep}
              onClick={() => handleChoice("keep")}
              className="spring-tap flex-1 py-3.5 rounded-full font-bold text-sm bg-[var(--accent-keep)] text-white disabled:opacity-40"
            >
              KEEP ({me.keepsRemaining})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}