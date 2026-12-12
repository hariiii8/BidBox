"use client";

import { useState, useEffect } from "react";
import { RoomDocument, MOVIE_SUB_CATEGORIES } from "@/types/game";
import {
  placeBid,
  passTurn,
  resolveCurrentAuctionItem,
  getPlayerMaxAllowedBid,
  canAnyOpponentOutbid,
} from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";

interface AuctionViewProps {
  room: RoomDocument;
  currentPlayerId: string;
  onRoomMutated: (next: RoomDocument) => void;
}

export function AuctionView({ room, currentPlayerId, onRoomMutated }: AuctionViewProps) {
  const [customBid, setCustomBid] = useState("");
  const [secondsLeft, setSecondsLeft] = useState<number>(room.config.turnTimerSeconds);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [slideOut, setSlideOut] = useState(false);
  const [prevIndex, setPrevIndex] = useState(room.currentItemIndex);

  const players = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const me = room.players[currentPlayerId];
  const currentItem = room.pool[room.currentItemIndex];
  const nextItem = room.pool[room.currentItemIndex + 1];

  const maxAllowed = me ? getPlayerMaxAllowedBid(room, currentPlayerId) : 0;
  const minRequired =
    room.highestBidderId === null
      ? room.config.minBasePrice
      : room.currentBid + room.config.minBidIncrement;

  const isMovieCrew = room.config.mode === "movie_crew";
  const activeRole = isMovieCrew ? MOVIE_SUB_CATEGORIES[room.activeSubCategoryIndex] : null;
  const isRosterLocked = me
    ? isMovieCrew
      ? me.purchasedItems.some((item) => item.subCategory === activeRole?.key)
      : me.purchasedItems.length >= room.config.itemsPerPlayer
    : true;

  const hasPassed = room.passedPlayerIds.includes(currentPlayerId);
  const isLeading = room.highestBidderId === currentPlayerId;
  const opponentCanOutbid = room.highestBidderId ? canAnyOpponentOutbid(room) : true;
  const canBid = !busy && !isRosterLocked && !hasPassed && !isLeading && maxAllowed >= minRequired;
  const canPass = !busy && !isRosterLocked && !hasPassed && !isLeading;

  useEffect(() => {
    if (room.currentItemIndex !== prevIndex) {
      setSlideOut(true);
      const t = setTimeout(() => {
        setSlideOut(false);
        setPrevIndex(room.currentItemIndex);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [room.currentItemIndex, prevIndex]);

  useEffect(() => {
    if (!room.turnDeadline) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((room.turnDeadline! - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0) {
        mutateRoom(room.code, (r) => {
          if (r.currentItemIndex !== room.currentItemIndex || r.phase !== "playing") return r;
          return resolveCurrentAuctionItem(r);
        })
          .then(onRoomMutated)
          .catch(() => {});
      }
    };
    tick();
    const id = setInterval(tick, 400);
    return () => clearInterval(id);
  }, [room.turnDeadline, room.currentItemIndex, room.highestBidderId, room.code, onRoomMutated]);

  const handleBid = async (amount: number) => {
    if (!canBid) return;
    setBusy(true);
    setErr(null);
    try {
      const next = await mutateRoom(room.code, (r) => placeBid(r, currentPlayerId, amount));
      onRoomMutated(next);
      setCustomBid("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid bid");
    } finally {
      setBusy(false);
    }
  };

  const handlePass = async () => {
    if (!canPass) return;
    setBusy(true);
    setErr(null);
    try {
      const next = await mutateRoom(room.code, (r) => passTurn(r, currentPlayerId));
      onRoomMutated(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Cannot pass");
    } finally {
      setBusy(false);
    }
  };

  if (!currentItem) return null;

  const leader = room.highestBidderId ? room.players[room.highestBidderId] : null;
  const tintClass = isMovieCrew ? "liquid-tint-crew" : "liquid-tint-auction";
  const maxStepLimit =
    room.highestBidderId !== null && room.config.maxBidIncrement
      ? room.currentBid + room.config.maxBidIncrement
      : maxAllowed;
  const effectiveMaxBid = Math.min(maxAllowed, maxStepLimit);

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-48 space-y-5 overflow-x-hidden">
      {/* Player HUD Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {players.map((p) => {
          const leading = room.highestBidderId === p.id;
          const slotLabel = isMovieCrew
            ? `${p.purchasedItems.length}/6`
            : `${p.purchasedItems.length}/${room.config.itemsPerPlayer}`;
          return (
            <div
              key={p.id}
              className={`liquid-pill px-3.5 py-2 flex items-center gap-2.5 shrink-0 transition-all duration-200 ${
                leading ? "ring-2 ring-[var(--accent-primary)] bg-white/20 dark:bg-white/10 scale-105" : ""
              }`}
            >
              <span className="text-lg">{p.avatar}</span>
              <div className="text-xs leading-tight">
                <p className="font-bold flex items-center gap-1">
                  {p.name}
                  {leading && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-ping" />}
                </p>
                <p className="opacity-80">
                  {p.budget} pts · {slotLabel}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3D Stack of Cards */}
      <div className="relative h-[300px] sm:h-[320px] flex items-center justify-center pt-2">
        {nextItem && (
          <div className="absolute top-4 w-[92%] h-[260px] sm:h-[280px] liquid-card opacity-30 scale-[0.95] translate-y-3 pointer-events-none blur-[0.5px]" />
        )}
        {room.pool.length > room.currentItemIndex + 2 && (
          <div className="absolute top-6 w-[86%] h-[260px] sm:h-[280px] liquid-card opacity-15 scale-[0.90] translate-y-6 pointer-events-none blur-[1px]" />
        )}

        <div
          className={`absolute top-0 w-full h-[280px] sm:h-[300px] liquid-card ${tintClass} p-5 sm:p-6 flex flex-col justify-between transition-all duration-300 ease-out ${
            slideOut
              ? "translate-x-[120%] rotate-12 opacity-0 pointer-events-none scale-95"
              : "translate-x-0 rotate-0 opacity-100"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="liquid-pill px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              {isMovieCrew && activeRole
                ? activeRole.label
                : `Item ${room.currentItemIndex + 1} of ${room.pool.length}`}
            </span>
            <span
              className={`px-3 py-1 text-xs font-mono rounded-full flex items-center gap-1.5 font-bold ${
                !opponentCanOutbid ? "bg-amber-500 text-black" : "liquid-pill-active"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {secondsLeft}s {!opponentCanOutbid ? "· Closing" : ""}
            </span>
          </div>

          <div className="space-y-1.5 py-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight line-clamp-2">{currentItem.title}</h1>
            <p className="text-sm sm:text-base opacity-85 font-medium line-clamp-1">{currentItem.subtitle}</p>
            {currentItem.contextTag && (
              <span className="inline-block liquid-pill px-2.5 py-0.5 text-[11px] mt-1 font-semibold">
                {currentItem.contextTag}
              </span>
            )}
          </div>

          <div className="liquid-panel p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider opacity-70">
                {leader ? "Highest Bid" : "Starting Price"}
              </p>
              <p className="text-xl font-extrabold">
                {leader ? room.currentBid : room.config.minBasePrice} pts
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider opacity-70">Leader</p>
              <p className="text-xs font-bold truncate max-w-[140px]">
                {leader ? `${leader.avatar} ${leader.name}` : "No bids yet"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Status & Auto-Advance Notice */}
      {me && (
        <p className="text-xs text-center font-medium opacity-85">
          {!opponentCanOutbid && leader
            ? `⚡ No opponent can outbid ${leader.name} — advancing in ${secondsLeft}s...`
            : isRosterLocked
            ? "Your roster is full for this round."
            : hasPassed
            ? "You passed on this item."
            : isLeading
            ? "✓ You currently hold the top bid!"
            : `Your max safe bid: ${maxAllowed} pts (Minimum: ${minRequired} pts)`}
        </p>
      )}

      {err && <p className="text-xs text-center font-semibold text-[#FF453A]">{err}</p>}

      {/* LIVE EMPTY ROSTER SLOTS (Auto-filling as items are purchased) */}
      {me && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider opacity-75">
              {isMovieCrew ? "Your 6 Movie Crew Slots" : `Your Roster Slots (${me.purchasedItems.length}/${room.config.itemsPerPlayer})`}
            </h3>
            <span className="text-xs font-semibold opacity-75">Budget: {me.budget} pts</span>
          </div>

          {isMovieCrew ? (
            <div className="grid grid-cols-2 gap-2.5">
              {MOVIE_SUB_CATEGORIES.map((role) => {
                const filled = me.purchasedItems.find((i) => i.subCategory === role.key);
                const isCurrentCat = activeRole?.key === role.key;
                return filled ? (
                  <div
                    key={role.key}
                    className="liquid-panel p-3 text-xs border border-[var(--accent-primary)]/50 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[var(--accent-primary)]">
                      <span>{role.shortLabel}</span>
                      <span>{filled.soldPrice} pts</span>
                    </div>
                    <p className="font-extrabold line-clamp-1">{filled.title}</p>
                    <p className="opacity-70 line-clamp-1">{filled.subtitle}</p>
                  </div>
                ) : (
                  <div
                    key={role.key}
                    className={`rounded-2xl border border-dashed p-3 text-xs flex flex-col justify-between min-h-[72px] ${
                      isCurrentCat ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/5" : "border-white/15 opacity-55"
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider">{role.label}</span>
                    <span className="text-[11px] opacity-70">{isCurrentCat ? "Drafting now..." : "Empty Slot"}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: room.config.itemsPerPlayer }).map((_, slotIdx) => {
                const filled = me.purchasedItems[slotIdx];
                return filled ? (
                  <div
                    key={filled.id}
                    className="liquid-panel p-3 text-xs border border-[var(--accent-primary)]/50 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[var(--accent-primary)]">
                      <span>Slot #{slotIdx + 1}</span>
                      <span>{filled.soldPrice} pts</span>
                    </div>
                    <p className="font-extrabold line-clamp-1">{filled.title}</p>
                    <p className="opacity-70 line-clamp-1">{filled.subtitle}</p>
                  </div>
                ) : (
                  <div
                    key={`empty_${slotIdx}`}
                    className="rounded-2xl border border-dashed border-white/15 p-3 text-xs flex flex-col justify-between min-h-[72px] opacity-50"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider">Slot #{slotIdx + 1}</span>
                    <span className="text-[11px]">Empty Slot</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Control Dock */}
      <div className="fixed bottom-3 inset-x-4 max-w-2xl mx-auto z-30">
        <div className="liquid-dock pb-safe-dock px-4 py-3 space-y-2.5">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[0, room.config.minBidIncrement, room.config.minBidIncrement * 2].map((extra, idx) => {
              const target = minRequired + extra;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!canBid || target > effectiveMaxBid}
                  onClick={() => handleBid(target)}
                  className="spring-tap px-4 py-2.5 rounded-full font-bold text-xs sm:text-sm bg-[var(--accent-primary)] text-white disabled:opacity-35 shrink-0"
                >
                  Bid {target}
                </button>
              );
            })}
            <button
              type="button"
              disabled={!canPass}
              onClick={handlePass}
              className="liquid-pill spring-tap px-4 py-2.5 text-xs sm:text-sm font-bold disabled:opacity-35 shrink-0"
            >
              Pass
            </button>
            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              <input
                type="text"
                inputMode="numeric"
                disabled={!canBid}
                value={customBid}
                onChange={(e) => setCustomBid(e.target.value.replace(/\D/g, ""))}
                placeholder="Custom"
                className="liquid-input w-20 px-2.5 py-2 text-xs font-bold"
              />
              <button
                type="button"
                disabled={!canBid || !customBid || Number(customBid) < minRequired || Number(customBid) > effectiveMaxBid}
                onClick={() => handleBid(Number(customBid))}
                className="liquid-pill-active spring-tap px-3 py-2 text-xs disabled:opacity-35"
              >
                Bid
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}