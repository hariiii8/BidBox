"use client";

import { useState } from "react";
import { RoomDocument, GameMode } from "@/types/game";
import { updateRoomConfig, validateStartMatch, startMatch } from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";
import { parseCustomListText } from "@/lib/curatedPacks";

interface LobbyViewProps {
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
  const [showAdvanced, setShowAdvanced] = useState(false);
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
      const next = await mutateRoom(room.code, (r) => ({ ...r, pool: data.items, updatedAt: Date.now() }));
      onRoomMutated(next);
      setSourceLabel(data.source === "gemini" ? "Gemini AI" : "Curated Pack");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "List generation failed");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyPaste = async () => {
    const items = parseCustomListText(pasteText, room.config.mode);
    if (items.length === 0) return;
    const next = await mutateRoom(room.code, (r) => ({ ...r, pool: items, updatedAt: Date.now() }));
    onRoomMutated(next);
    setSourceLabel("Custom Paste");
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
      <section className="liquid-panel p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider opacity-70">Room Code</p>
            <p className="text-2xl font-mono font-extrabold tracking-widest">{room.code}</p>
          </div>
          <button type="button" onClick={handleCopyInvite} className="liquid-pill spring-tap px-4 py-2 text-sm font-semibold">
            {copied ? "Invite Link Copied!" : "Copy Invite Link"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {players.map((p) => (
            <span key={p.id} className="liquid-pill px-3.5 py-1.5 text-sm font-medium flex items-center gap-2">
              <span>{p.avatar}</span>
              <span>{p.name}</span>
              {p.isHost && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-primary)] text-white">HOST</span>}
            </span>
          ))}
        </div>

        <div className="liquid-pill px-4 py-2.5 text-xs font-medium">
          {count < 2
            ? `Waiting for friends to join... (${count} connected — need at least 2 real players to start)`
            : `${count} real players connected — ready to play!`}
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {MODES.map((m) => {
          const active = room.config.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={!isHost}
              onClick={() => isHost && patchConfig({ mode: m.id })}
              className={`liquid-card ${m.tint} p-4 text-left spring-tap space-y-1.5 ${active ? "ring-2 ring-[var(--accent-primary)]" : "opacity-85"}`}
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

      <section className="liquid-panel p-5 space-y-4">
        <h2 className="font-bold text-lg">{isHost ? "Match Rules & Category" : "Active Room Rules"}</h2>

        <div className="space-y-2">
          <label className="text-xs font-semibold opacity-80 block">Category or Theme Prompt</label>
          <input
            type="text"
            disabled={!isHost}
            value={room.config.categoryPrompt}
            onChange={(e) => patchConfig({ categoryPrompt: e.target.value })}
            placeholder="e.g., 2010s Tamil Heroes, IPL Legends, Street Food..."
            className="liquid-input w-full px-4 py-3 text-sm"
          />
          {isHost && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {QUICK_TOPICS.map((t) => (
                <button key={t} type="button" onClick={() => patchConfig({ categoryPrompt: t })} className="liquid-pill spring-tap px-3 py-1.5 text-xs whitespace-nowrap">
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {room.config.mode === "custom_auction" && (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs opacity-80 block mb-1">Total Pool (L)</label>
              <input type="number" min={1} disabled={!isHost} value={room.config.totalPoolSize} onChange={(e) => patchConfig({ totalPoolSize: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="text-xs opacity-80 block mb-1">Items / Player (K)</label>
              <input type="number" min={1} disabled={!isHost} value={room.config.itemsPerPlayer} onChange={(e) => patchConfig({ itemsPerPlayer: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label className="text-xs opacity-80 block mb-1">Starting Budget</label>
              <input type="number" min={1} disabled={!isHost} value={room.config.startingBudget} onChange={(e) => patchConfig({ startingBudget: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2.5 text-sm" />
            </div>
          </div>
        )}

        {room.config.mode === "movie_crew" && (
          <div className="space-y-3">
            <div>
              <label className="text-xs opacity-80 block mb-1">Starting Budget</label>
              <input type="number" min={1} disabled={!isHost} value={room.config.startingBudget} onChange={(e) => patchConfig({ startingBudget: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2.5 text-sm" />
            </div>
            <p className="liquid-pill px-3.5 py-2 text-xs">
              Auto-generates {Math.max(2, count) + 1} candidates per role across 6 roles ({6 * (Math.max(2, count) + 1)} total).
            </p>
          </div>
        )}

        {room.config.mode === "keep_or_cut" && (
          <div className="space-y-3">
            <div>
              <label className="text-xs opacity-80 block mb-1">Total Blind Cards (Even Count M)</label>
              <input type="number" min={2} disabled={!isHost} value={room.config.keepOrCutTotal} onChange={(e) => patchConfig({ keepOrCutTotal: Math.max(2, Number(e.target.value) || 2) })} className="liquid-input w-full px-3 py-2.5 text-sm" />
            </div>
            <p className="liquid-pill px-3.5 py-2 text-xs">
              Each player gets {effectiveM / 2} Keeps &amp; {effectiveM / 2} Cuts — zero budgets, no take-backs.
            </p>
          </div>
        )}

        {isHost && room.config.mode !== "keep_or_cut" && (
          <div>
            <button type="button" onClick={() => setShowAdvanced((v) => !v)} className="text-xs font-semibold opacity-80 underline">
              {showAdvanced ? "Hide Advanced Auction Settings" : "Show Advanced Auction Settings"}
            </button>
            {showAdvanced && (
              <div className="grid grid-cols-3 gap-3 mt-3">
                <div>
                  <label className="text-xs opacity-80 block mb-1">Min Increment</label>
                  <input type="number" min={1} value={room.config.minBidIncrement} onChange={(e) => patchConfig({ minBidIncrement: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs opacity-80 block mb-1">Base Price</label>
                  <input type="number" min={1} value={room.config.minBasePrice} onChange={(e) => patchConfig({ minBasePrice: Math.max(1, Number(e.target.value) || 1) })} className="liquid-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs opacity-80 block mb-1">Timer (sec)</label>
                  <input type="number" min={5} value={room.config.turnTimerSeconds} onChange={(e) => patchConfig({ turnTimerSeconds: Math.max(5, Number(e.target.value) || 5) })} className="liquid-input w-full px-3 py-2 text-sm" />
                </div>
              </div>
            )}
          </div>
        )}

        {isHost && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="button" disabled={isGenerating} onClick={handleGenerateList} className="spring-tap px-5 py-3 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white">
              {isGenerating ? "Generating..." : "Generate Game List"}
            </button>
            <button type="button" onClick={() => setShowPasteModal(true)} className="liquid-pill spring-tap px-4 py-3 text-sm font-semibold">
              Paste / Inspect ({room.pool.length})
            </button>
            {sourceLabel && <span className="liquid-pill px-3 py-1.5 text-xs">Loaded via {sourceLabel}</span>}
          </div>
        )}

        {errorMsg && <p className="text-xs font-semibold text-[#FF453A]">{errorMsg}</p>}
      </section>

      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 backdrop-blur-md bg-black/40">
          <div className="liquid-panel w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Custom List ({room.pool.length} loaded)</h3>
              <button type="button" onClick={() => setShowPasteModal(false)} className="liquid-pill px-3 py-1 text-xs">Close</button>
            </div>
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"Paste 1 item per line:\nVijay | Thalapathy | Mass Hero\nAjith Kumar | AK | Racing Icon"}
              className="liquid-input w-full p-3 text-sm"
            />
            <button type="button" onClick={handleApplyPaste} className="spring-tap w-full py-3 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white">
              Use Pasted Items
            </button>
          </div>
        </div>
      )}

      <div className="fixed bottom-3 inset-x-4 max-w-2xl mx-auto z-30">
        <div className="liquid-dock pb-safe-dock px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs font-medium opacity-85 truncate">
            {check.valid ? `${room.pool.length} items ready` : check.reason}
          </span>
          <button
            type="button"
            disabled={!isHost || !check.valid}
            onClick={handleStart}
            className="spring-tap px-5 py-2.5 rounded-full font-bold text-sm bg-[var(--accent-primary)] text-white disabled:opacity-40 shrink-0"
          >
            {isHost ? "Start Match" : "Waiting for Host"}
          </button>
        </div>
      </div>
    </div>
  );
}