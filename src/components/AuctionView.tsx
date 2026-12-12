"use client";

import { useState, useEffect } from "react";
import { RoomDocument, MOVIE_SUB_CATEGORIES } from "@/types/game";
import {
  placeBid,
  passTurn,
  resolveCurrentAuctionItem,
  getPlayerMaxAllowedBid,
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
  const canBid = !busy && !isRosterLocked && !hasPassed && !isLeading && maxAllowed >= minRequired;
  const canPass = !busy && !isRosterLocked && !hasPassed && !isLeading;

  // Trigger smooth card slide-out when item resolves / index advances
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
      if (rem === 0 && me?.isHost) {
        mutateRoom(room.code, (r) => resolveCurrentAuctionItem(r))
          .then(onRoomMutated)
          .catch(() => {});
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [room.turnDeadline, room.currentItemIndex, room.highestBidderId, room.code, me?.isHost, onRoomMutated]);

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

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-48 space-y-5 overflow-x-hidden">
      {/* Player HUD Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {players.map((p) => {
          const leading = room.highestBidderId === p.id;
          const slotLabel = isMovieCrew ? `${p.purchasedItems.length}/6` : `${p.purchasedItems.length}/${room.config.itemsPerPlayer}`;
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
      <div className="relative h-[320px] sm:h-[340px] flex items-center justify-center pt-2">
        {/* Visual Background Cards in Stack */}
        {nextItem && (
          <div className="absolute top-4 w-[92%] h-[280px] sm:h-[300px] liquid-card opacity-30 scale-[0.95] translate-y-3 pointer-events-none blur-[0.5px]" />
        )}
        {room.pool.length > room.currentItemIndex + 2 && (
          <div className="absolute top-6 w-[86%] h-[280px] sm:h-[300px] liquid-card opacity-15 scale-[0.90] translate-y-6 pointer-events-none blur-[1px]" />
        )}

        {/* Current Active Bidding Card */}
        <div
          className={`absolute top-0 w-full h-[300px] sm:h-[320px] liquid-card ${tintClass} p-5 sm:p-6 flex flex-col justify-between transition-all duration-300 ease-out ${
            slideOut
              ? "translate-x-[120%] rotate-12 opacity-0 pointer-events-none scale-95"
              : "translate-x-0 rotate-0 opacity-100"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="liquid-pill px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              {isMovieCrew && activeRole ? `${activeRole.label}` : `Item ${room.currentItemIndex + 1} of ${room.pool.length}`}
            </span>
            <span className="liquid-pill-active px-3 py-1 text-xs font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {secondsLeft}s
            </span>
          </div>

          <div className="space-y-1.5 py-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight line-clamp-2">{currentItem.title}</h1>
            <p className="text-sm sm:text-base opacity-85 font-medium line-clamp-1">{currentItem.subtitle}</p>
            {currentItem.contextTag && (
              <span className="inline-block liquid-pill px-2.5 py-0.5 text-[11px] mt-1 font-semibold">{currentItem.contextTag}</span>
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
              <p className="text-xs font-bold truncate max-w-[120px]">
                {leader ? `${leader.avatar} ${leader.name}` : "No bids yet"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Roster & Info Bar */}
      {me && (
        <p className="text-xs text-center font-medium opacity-80">
          {isRosterLocked
            ? "Your roster is full for this round."
            : hasPassed
            ? "You passed on this item."
            : isLeading
            ? "✓ You currently hold the top bid!"
            : `Your max allowed bid: ${maxAllowed} pts (Minimum: ${minRequired} pts)`}
        </p>
      )}

      {err && <p className="text-xs text-center font-semibold text-[#FF453A]">{err}</p>}

      {/* Your Draft Collection Grid */}
      {me && me.purchasedItems.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider opacity-70">Your Draft Collection</h3>
          <div className="grid grid-cols-2 gap-2">
            {me.purchasedItems.map((item) => (
              <div
                key={item.id}
                className="liquid-panel p-3 text-xs border border-white/20 animate-fade-in flex flex-col justify-between gap-1"
              >
                <div>
                  <p className="font-extrabold line-clamp-1">{item.title}</p>
                  <p className="opacity-75 truncate">{item.subtitle}</p>
                </div>
                <div className="flex items-center justify-between mt-1 text-[10px] font-semibold text-[var(--accent-primary)]">
                  <span>{item.subCategory ? MOVIE_SUB_CATEGORIES.find(r => r.key === item.subCategory)?.label : "Drafted"}</span>
                  <span>{item.soldPrice} pts</span>
                </div>
              </div>
            ))}
          </div>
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
                  disabled={!canBid || target > maxAllowed}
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
                type="number"
                min={minRequired}
                disabled={!canBid}
                value={customBid}
                onChange={(e) => setCustomBid(e.target.value)}
                placeholder="Custom"
                className="liquid-input w-20 px-2.5 py-2 text-xs"
              />
              <button
                type="button"
                disabled={!canBid || !customBid || Number(customBid) < minRequired || Number(customBid) > maxAllowed}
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