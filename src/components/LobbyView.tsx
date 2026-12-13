"use client";

import { useState, useEffect } from "react";
import { RoomDocument, GameMode } from "@/types/game";
import {
  updateRoomConfig,
  validateStartMatch,
  startMatch,
  computeRequiredPoolSize,
} from "@/lib/gameEngine";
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

const QUICK_TOPICS = ["Marvel Characters", "Tamil Cinema Legends", "IPL Superstars", "Hollywood Icons", "Global Street Food", "Iconic Supercars"];

export function LobbyView({ room, currentPlayerId, onRoomMutated }: LobbyViewProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const [playersInput, setPlayersInput] = useState(String(room.config.targetPlayerCount || 2));
  const [slotsInput, setSlotsInput] = useState(String(room.config.itemsPerPlayer || 5));
  const [budgetInput, setBudgetInput] = useState(String(room.config.startingBudget || 1000));
  const [basePriceInput, setBasePriceInput] = useState(String(room.config.minBasePrice || 20));
  const [minStepInput, setMinStepInput] = useState(String(room.config.minBidIncrement || 10));
  const [maxIncInput, setMaxIncInput] = useState(String(room.config.maxBidIncrement ?? 200));
  const [timerInput, setTimerInput] = useState(String(room.config.turnTimerSeconds || 15));
  const [keepSlotsInput, setKeepSlotsInput] = useState(String(Math.floor((room.config.keepOrCutTotal || 8) / 2)));

  useEffect(() => {
    setPlayersInput(String(room.config.targetPlayerCount || 2));
    setSlotsInput(String(room.config.itemsPerPlayer || 5));
    setBudgetInput(String(room.config.startingBudget || 1000));
    setBasePriceInput(String(room.config.minBasePrice || 20));
    setMinStepInput(String(room.config.minBidIncrement || 10));
    setMaxIncInput(room.config.maxBidIncrement ? String(room.config.maxBidIncrement) : "");
    setTimerInput(String(room.config.turnTimerSeconds || 15));
    setKeepSlotsInput(String(Math.floor((room.config.keepOrCutTotal || 8) / 2)));
  }, [
    room.config.targetPlayerCount,
    room.config.itemsPerPlayer,
    room.config.startingBudget,
    room.config.minBasePrice,
    room.config.minBidIncrement,
    room.config.maxBidIncrement,
    room.config.turnTimerSeconds,
    room.config.keepOrCutTotal,
  ]);

  const players = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const isHost = Boolean(room.players[currentPlayerId]?.isHost);
  const connectedCount = players.length;
  const check = validateStartMatch(room);

  const effectivePlayers = Math.max(2, Number(playersInput) || connectedCount || 2);
  const calculatedDeckSize = computeRequiredPoolSize(
    {
      ...room.config,
      targetPlayerCount: effectivePlayers,
      itemsPerPlayer: Math.max(1, Number(slotsInput) || 5),
      keepOrCutTotal: Math.max(1, Number(keepSlotsInput) || 4) * 2,
    },
    effectivePlayers
  );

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
    const exactCount = calculatedDeckSize;
    try {
      const clientApiKey =
        typeof window !== "undefined"
          ? localStorage.getItem("draftglass_gemini_key") ||
            localStorage.getItem("bidbox_gemini_key") ||
            localStorage.getItem("gemini_api_key") ||
            undefined
          : undefined;

      const res = await fetch("/api/generate-list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: room.config.mode,
          categoryPrompt: room.config.categoryPrompt,
          exactCount,
          playerCount: effectivePlayers,
          clientApiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "API list generation failed");
      if (!Array.isArray(data.items) || data.items.length === 0) throw new Error("No items generated");

      const shuffled = [...data.items].sort(() => Math.random() - 0.5);
      const next = await mutateRoom(room.code, (r) => ({
        ...r,
        config: { ...r.config, totalPoolSize: exactCount },
        pool: shuffled,
        updatedAt: Date.now(),
      }));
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
          {connectedCount < 2
            ? `Waiting for friends to join... (${connectedCount}/${room.config.targetPlayerCount} players — need at least 2)`
            : `${connectedCount}/${room.config.targetPlayerCount} players connected — ready to play!`}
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

      {/* Host Configuration */}
      {isHost ? (
        <section className="liquid-panel p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold">Host Setup</h3>
            <span className="liquid-pill px-3 py-1 text-xs font-bold text-[var(--accent-primary)]">
              Auto Deck: {calculatedDeckSize} Cards
            </span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold opacity-80 block">Category / Theme</label>
            <input
              type="text"
              value={room.config.categoryPrompt}
              onChange={(e) => patchConfig({ categoryPrompt: e.target.value })}
              placeholder="e.g., Marvel Characters, Tamil Cinema Legends, IPL Superstars..."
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
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Players Count</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={playersInput}
                    onChange={(e) => setPlayersInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(2, Number(playersInput) || 2);
                      setPlayersInput(String(val));
                      patchConfig({ targetPlayerCount: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Slots / Player</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={slotsInput}
                    onChange={(e) => setSlotsInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(slotsInput) || 5);
                      setSlotsInput(String(val));
                      patchConfig({ itemsPerPlayer: val });
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Starting Budget</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(10, Number(budgetInput) || 1000);
                      setBudgetInput(String(val));
                      patchConfig({ startingBudget: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Starting Price</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={basePriceInput}
                    onChange={(e) => setBasePriceInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(basePriceInput) || 20);
                      setBasePriceInput(String(val));
                      patchConfig({ minBasePrice: val });
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Min Step</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3 py-2.5 text-base font-bold"
                    value={minStepInput}
                    onChange={(e) => setMinStepInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(minStepInput) || 10);
                      setMinStepInput(String(val));
                      patchConfig({ minBidIncrement: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Max Increment</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="None"
                    className="liquid-input w-full px-3 py-2.5 text-base font-bold"
                    value={maxIncInput}
                    onChange={(e) => setMaxIncInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = maxIncInput === "" ? undefined : Math.max(1, Number(maxIncInput));
                      patchConfig({ maxBidIncrement: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Bid Timer (s)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3 py-2.5 text-base font-bold"
                    value={timerInput}
                    onChange={(e) => setTimerInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(3, Number(timerInput) || 15);
                      setTimerInput(String(val));
                      patchConfig({ turnTimerSeconds: val });
                    }}
                  />
                </div>
              </div>

              <p className="text-[11px] opacity-75">
                Formula: ({effectivePlayers} players × {Math.max(1, Number(slotsInput) || 5)} slots) + {effectivePlayers} extra ={" "}
                <strong>{calculatedDeckSize} total cards</strong>.
              </p>
            </div>
          )}

          {room.config.mode === "movie_crew" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Players Count</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={playersInput}
                    onChange={(e) => setPlayersInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(2, Number(playersInput) || 2);
                      setPlayersInput(String(val));
                      patchConfig({ targetPlayerCount: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Starting Budget</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(10, Number(budgetInput) || 1000);
                      setBudgetInput(String(val));
                      patchConfig({ startingBudget: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Starting Price</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={basePriceInput}
                    onChange={(e) => setBasePriceInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(basePriceInput) || 20);
                      setBasePriceInput(String(val));
                      patchConfig({ minBasePrice: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Min Step</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={minStepInput}
                    onChange={(e) => setMinStepInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(minStepInput) || 10);
                      setMinStepInput(String(val));
                      patchConfig({ minBidIncrement: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Max Increment</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="None"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={maxIncInput}
                    onChange={(e) => setMaxIncInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = maxIncInput === "" ? undefined : Math.max(1, Number(maxIncInput));
                      patchConfig({ maxBidIncrement: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Bid Timer (s)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={timerInput}
                    onChange={(e) => setTimerInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(3, Number(timerInput) || 15);
                      setTimerInput(String(val));
                      patchConfig({ turnTimerSeconds: val });
                    }}
                  />
                </div>
              </div>
              <p className="text-[11px] opacity-75">
                6 Crew Categories × ({effectivePlayers} players + 1 extra) = <strong>{calculatedDeckSize} total cards</strong>.
              </p>
            </div>
          )}

          {room.config.mode === "keep_or_cut" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Players Count</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={playersInput}
                    onChange={(e) => setPlayersInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(2, Number(playersInput) || 2);
                      setPlayersInput(String(val));
                      patchConfig({ targetPlayerCount: val });
                    }}
                  />
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-wider opacity-75 block mb-1">Keep Slots (Cut = Same)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="liquid-input w-full px-3.5 py-2.5 text-base font-bold"
                    value={keepSlotsInput}
                    onChange={(e) => setKeepSlotsInput(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      const val = Math.max(1, Number(keepSlotsInput) || 4);
                      setKeepSlotsInput(String(val));
                      patchConfig({ keepOrCutTotal: val * 2 });
                    }}
                  />
                </div>
              </div>
              <p className="text-[11px] opacity-75">
                {Math.max(1, Number(keepSlotsInput) || 4)} Keep slots + {Math.max(1, Number(keepSlotsInput) || 4)} Cut slots ={" "}
                <strong>{calculatedDeckSize} exact cards</strong> (zero extras).
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerateList}
              className="spring-tap px-5 py-3 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white disabled:opacity-50"
            >
              {isGenerating ? "Generating..." : `Generate ${calculatedDeckSize} Mystery Cards`}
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
                Shuffle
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
                All names stay hidden from everyone (including the Host) until each card drops into the live game.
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