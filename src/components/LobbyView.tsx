"use client";

import { useState } from "react";
import { RoomDocument, GameMode } from "@/types/game";
import { updateRoomConfig, validateStartMatch, startMatch } from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";
import { parseCustomListText } from "@/lib/curatedPacks";

export interface LobbyViewProps {
  room: RoomDocument;
  currentPlayerId: string;
  onRoomMutated: (next: RoomDocument) => void;
}

const MODES: { id: GameMode; title: string; desc: string; tint: string }[] = [
  { id: "custom_auction", title: "Custom Auction", desc: "Outbid friends on any category with strict roster caps", tint: "liquid-tint-auction" },
  { id: "movie_crew", title: "Movie Crew Draft", desc: "Draft 6 iconic film roles one category at a time", tint: "liquid-tint-crew" },
  { id: "keep_or_cut", title: "Keep or Cut", desc: "Blind 1-by-1 reveals with 50/50 quotas & zero budgets", tint: "liquid-tint-keepcut" },
];

const QUICK_TOPICS = ["Tamil Cinema Legends", "IPL Superstars", "Hollywood Icons", "Global Street Food", "Iconic Supercars"];

export function LobbyView({ room, currentPlayerId, onRoomMutated }: LobbyViewProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const players = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const isHost = Boolean(room.players[currentPlayerId]?.isHost);
  const count = players.length;
  const check = validateStartMatch(room);
  const effectiveM = room.config.keepOrCutTotal % 2 === 0 ? room.config.keepOrCutTotal : room.config.keepOrCutTotal + 1;

  const patchConfig = async (patch: Partial<RoomDocument["config"]>) => {
    try {
      const next = await mutateRoom(room.code, (r) => updateRoomConfig(r, patch));
      onRoomMutated(next);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to update settings");
    }
  };

  const handleCopyInvite = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}?room=${room.code}` : room.code;
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGenerateList = async () => {
    setIsGenerating(true);
    setErrorMsg(null);
    const exactCount =
      room.config.mode === "custom_auction"
        ? room.config.totalPoolSize
        : room.config.mode === "movie_crew"
        ? 6 * (Math.max(2, count) + 1)
        : effectiveM;
    try {
      const clientApiKey = typeof window !== "undefined" ? localStorage.getItem("draftglass_gemini_key") || undefined : undefined;
      const res = await fetch("/api/generate-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: room.config.mode,
          categoryPrompt: room.config.categoryPrompt,
          exactCount,
          playerCount: Math.max(2, count),
          clientApiKey,
        }),
      });
      const data = await res.json();
      if (!Array.isArray(data.items) || data.items.length === 0) throw new Error("No items generated");
      const shuffled = [...data.items].sort(() => Math.random() - 0.5);
      const next = await mutateRoom(room.code, (r) => ({ ...r, pool: shuffled, updatedAt: Date.now() }));
      onRoomMutated(next);
      setSourceLabel(data.source === "gemini" ? "Gemini AI" : "Curated Pack");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "List generation failed");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleShufflePool = async () => {
    if (!isHost || room.pool.length < 2) return;
    const shuffled = [...room.pool].sort(() => Math.random() - 0.5);
    const next = await mutateRoom(room.code, (r) => ({ ...r, pool: shuffled, updatedAt: Date.now() }));
    onRoomMutated(next);
  };

  const handleApplyPaste = async () => {
    const items = parseCustomListText(pasteText, room.config.mode);
    if (items.length === 0) return;
    const shuffled = [...items].sort(() => Math.random() - 0.5);
    const next = await mutateRoom(room.code, (r) => ({ ...r, pool: shuffled, updatedAt: Date.now() }));
    onRoomMutated(next);
    setSourceLabel("Custom List");
    setPasteText("");
    setShowPasteModal(false);
  };

  const handleStart = async () => {
    try {
      const next = await mutateRoom(room.code, (r) => startMatch(r));
      onRoomMutated(next);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Cannot start match");
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-36 space-y-5">
      {/* Room Invite & Connected Players */}
      <section className="liquid-panel p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider opacity-70">Room Code</p>
            <p className="text-2xl font-mono font-extrabold tracking-widest">{room.code}</p>
          </div>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="liquid-pill spring-tap px-4 py-2 text-sm font-semibold"
          >
            {copied ? "Invite Link Copied!" : "Copy Invite Link"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {players.map((p) => (
            <span key={p.id} className="liquid-pill px-3.5 py-1.5 text-sm font-medium flex items-center gap-2">
              <span>{p.avatar}</span>
              <span>{p.name}</span>
              {p.isHost && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-primary)] text-white">
                  HOST
                </span>
              )}
            </span>
          ))}
        </div>

        <div className="liquid-pill px-4 py-2.5 text-xs font-medium">
          {count < 2
            ? `Waiting for friends to join... (${count} connected — need at least 2 players)`
            : `${count} players connected — ready to play!`}
        </div>
      </section>

      {/* Game Mode Selector */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {MODES.map((m) => {
          const active = room.config.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={!isHost}
              onClick={() => isHost && patchConfig({ mode: m.id })}
              className={`liquid-card ${m.tint} p-4 text-left spring-tap space-y-1.5 ${
                active ? "ring-2 ring-[var(--accent-primary)]" : "opacity-85"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-base">{m.title}</h3>
                {active && <span className="liquid-pill-active px-2.5 py-0.5 text-[11px]">Selected</span>}
              </div>
              <p className="text-xs opacity-80 leading-relaxed">{m.desc}</p>
            </button>
          );
        })}
      </section>

      {/* Host Configuration (Blind Deck — Names Hidden Until Live Auction) */}
      {isHost ? (
        <section className="liquid-panel p-5 space-y-4">
          <h3 className="text-lg font-bold">Host Setup</h3>

          <div className="space-y-2">
            <label className="text-xs font-semibold opacity-80 block">Category / Theme</label>
            <input
              type="text"
              value={room.config.categoryPrompt}
              onChange={(e) => patchConfig({ categoryPrompt: e.target.value })}
              placeholder="e.g., Tamil Cinema Legends, IPL Superstars, Street Food..."
              className="liquid-input w-full px-4 py-3 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => patchConfig({ categoryPrompt: t })}
                  className="liquid-pill spring-tap px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {room.config.mode === "custom_auction" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="text-[11px] opacity-80 block mb-1">Pool Size</label>
                <input
                  type="number"
                  className="liquid-input w-full px-3 py-2 text-sm"
                  min={2}
                  value={room.config.totalPoolSize}
                  onChange={(e) => patchConfig({ totalPoolSize: Math.max(2, Number(e.target.value) || 2) })}
                />
              </div>
              <div>
                <label className="text-[11px] opacity-80 block mb-1">Slots / Player</label>
                <input
                  type="number"
                  className="liquid-input w-full px-3 py-2 text-sm"
                  min={1}
                  value={room.config.itemsPerPlayer}
                  onChange={(e) => patchConfig({ itemsPerPlayer: Math.max(1, Number(e.target.value) || 1) })}
                />
              </div>
              <div>
                <label className="text-[11px] opacity-80 block mb-1">Budget (pts)</label>
                <input
                  type="number"
                  className="liquid-input w-full px-3 py-2 text-sm"
                  min={100}
                  step={100}
                  value={room.config.startingBudget}
                  onChange={(e) => patchConfig({ startingBudget: Math.max(100, Number(e.target.value) || 1000) })}
                />
              </div>
              <div>
                <label className="text-[11px] opacity-80 block mb-1">Base Bid</label>
                <input
                  type="number"
                  className="liquid-input w-full px-3 py-2 text-sm"
                  min={10}
                  step={10}
                  value={room.config.minBasePrice}
                  onChange={(e) => patchConfig({ minBasePrice: Math.max(10, Number(e.target.value) || 50) })}
                />
              </div>
            </div>
          )}

          {room.config.mode === "keep_or_cut" && (
            <div>
              <label className="text-xs opacity-80 block mb-1">Total Cards in Deck (Even Number)</label>
              <input
                type="number"
                className="liquid-input w-32 px-3 py-2 text-sm"
                min={2}
                step={2}
                value={effectiveM}
                onChange={(e) => patchConfig({ keepOrCutTotal: Math.max(2, Number(e.target.value) || 8) })}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateList}
              className="spring-tap px-5 py-3 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white disabled:opacity-50"
            >
              {isGenerating ? "Generating..." : "Generate Mystery Deck"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteText("");
                setShowPasteModal(true);
              }}
              className="liquid-pill spring-tap px-4 py-3 text-sm font-semibold"
            >
              Paste Custom List
            </button>
            {room.pool.length > 1 && (
              <button
                type="button"
                onClick={handleShufflePool}
                className="liquid-pill spring-tap px-3.5 py-3 text-xs font-semibold"
              >
                Shuffle Deck
              </button>
            )}
            {sourceLabel && <span className="liquid-pill px-3 py-1.5 text-xs">{sourceLabel}</span>}
          </div>

          {room.pool.length > 0 && (
            <div className="liquid-panel p-4 text-center space-y-1 border border-white/10">
              <p className="text-sm font-bold">
                🔒 {room.pool.length} Mystery Cards Sealed & Shuffled
              </p>
              <p className="text-xs opacity-75">
                All names stay hidden from everyone (including the Host) until each card drops into the live auction!
              </p>
            </div>
          )}

          {errorMsg && <p className="text-xs font-semibold text-[#FF453A]">{errorMsg}</p>}
        </section>
      ) : (
        <section className="liquid-panel p-5 space-y-2 text-center">
          <p className="text-sm font-bold">
            {room.pool.length > 0
              ? `🔒 ${room.pool.length} Mystery Cards Sealed & Ready`
              : "⏳ Host is preparing the mystery deck..."}
          </p>
          <p className="text-xs opacity-75">
            Each card will be revealed live to all players one by one during the match.
          </p>
        </section>
      )}

      {/* Custom Paste Modal */}
      {showPasteModal && isHost && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="liquid-card w-full max-w-md p-5 space-y-3">
            <h3 className="text-base font-bold">Paste Custom List</h3>
            <p className="text-xs opacity-75">Enter one name per line. It will be shuffled and sealed immediately.</p>
            <textarea
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"Rajinikanth - Superstar\nKamal Haasan - Ulaganayagan\nVijay - Thalapathy"}
              className="liquid-input w-full p-3 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="liquid-pill px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent-primary)] text-white"
              >
                Seal & Shuffle List
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Floating Start Dock */}
      <section className="liquid-dock pb-safe-dock fixed bottom-3 inset-x-4 max-w-2xl mx-auto z-30">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium opacity-85 truncate">
            {check.valid ? `${room.pool.length} mystery cards sealed` : check.reason}
          </span>
          <button
            type="button"
            disabled={!isHost || !check.valid}
            onClick={handleStart}
            className="spring-tap px-5 py-2.5 rounded-full font-bold text-sm bg-[var(--accent-primary)] text-white disabled:opacity-40"
          >
            {isHost ? "Start Match" : "Waiting for Host"}
          </button>
        </div>
      </section>
    </div>
  );
}