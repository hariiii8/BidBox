"use client";

import { useState, useEffect, useRef } from "react";
import { RoomDocument } from "@/types/game";
import { computeResultsSummary, submitPeerVote, returnToLobby } from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";
import type { EvaluatedPlayerRank } from "@/app/api/evaluate-results/route";

interface ResultsViewProps {
  room: RoomDocument;
  currentPlayerId: string;
  onRoomMutated: (next: RoomDocument) => void;
}

export function ResultsView({ room, currentPlayerId, onRoomMutated }: ResultsViewProps) {
  const [busy, setBusy] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [rankings, setRankings] = useState<EvaluatedPlayerRank[]>([]);
  const [evalSource, setEvalSource] = useState<string | null>(null);
  const lastEvalKeyRef = useRef<string>("");

  const me = room.players[currentPlayerId];
  const summary = computeResultsSummary(room);

  const voteSignature = Object.values(room.players)
    .map((p) => `${p.id}:${p.votedForPlayerId || ""}`)
    .sort()
    .join("|");

  useEffect(() => {
    const evalKey = `${room.code}_${room.pool.length}_${voteSignature}`;
    if (lastEvalKeyRef.current === evalKey) return;
    lastEvalKeyRef.current = evalKey;

    let cancelled = false;
    const runEvaluation = async () => {
      setEvaluating(true);
      try {
        const clientApiKey =
          typeof window !== "undefined"
            ? localStorage.getItem("draftglass_gemini_key") ||
              localStorage.getItem("bidbox_gemini_key") ||
              localStorage.getItem("gemini_api_key") ||
              undefined
            : undefined;

        const res = await fetch("/api/evaluate-results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: room.config.mode,
            categoryPrompt: room.config.categoryPrompt,
            startingBudget: room.config.startingBudget,
            players: room.players,
            pool: room.pool,
            clientApiKey,
          }),
        });
        const data = await res.json();
        if (!cancelled && Array.isArray(data.rankings)) {
          setRankings(data.rankings);
          setEvalSource(data.source || "AI Judge");
        }
      } catch {
      } finally {
        if (!cancelled) setEvaluating(false);
      }
    };

    runEvaluation();
    return () => {
      cancelled = true;
    };
  }, [room.code, room.pool, room.players, room.config.mode, room.config.categoryPrompt, room.config.startingBudget, voteSignature]);

  const handleVote = async (candidateId: string) => {
    if (busy || candidateId === currentPlayerId) return;
    setBusy(true);
    try {
      const next = await mutateRoom(room.code, (r) => submitPeerVote(r, currentPlayerId, candidateId));
      onRoomMutated(next);
    } catch {
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await mutateRoom(room.code, (r) => returnToLobby(r));
      onRoomMutated(next);
    } catch {
    } finally {
      setBusy(false);
    }
  };

  const hasVoted = Boolean(me?.votedForPlayerId);

  const orderedStandings = summary.standings;

  const getRankBadge = (rank: number) => {
    if (rank === 1) return { label: "🥇 #1 CHAMPION", style: "bg-amber-400 text-black" };
    if (rank === 2) return { label: "🥈 #2 RUNNER-UP", style: "bg-slate-300 text-black" };
    if (rank === 3) return { label: "🥉 #3 THIRD", style: "bg-amber-700 text-white" };
    return { label: `#${rank}`, style: "liquid-pill" };
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-6">
      <div className="text-center space-y-1.5">
        <h1 className="text-3xl font-extrabold tracking-tight">Final Rankings</h1>
        <p className="text-sm opacity-80">
          {evaluating
            ? "Evaluating rosters & ratings..."
            : evalSource
            ? `Ranked by ${evalSource} + Peer Votes`
            : "Review draft rosters and vote for the MVP"}
        </p>
      </div>

      {!hasVoted && (
        <section className="liquid-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider opacity-85">Cast Your Bonus Vote (+5 pts)</h3>
            <span className="text-[11px] opacity-65">Cannot vote for yourself</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.values(room.players)
              .filter((p) => p.id !== currentPlayerId)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleVote(p.id)}
                  className="liquid-pill spring-tap px-4 py-2 text-sm font-semibold flex items-center gap-2"
                >
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                </button>
              ))}
          </div>
        </section>
      )}

      <section className="space-y-5">
        {orderedStandings.map((entry, idx) => {
          const p = entry.player;
          const evalData = rankings.find((r) => r.playerId === p.id);
          const rankNum = idx + 1;
          const badge = getRankBadge(rankNum);
          const isChampion = rankNum === 1;

          return (
            <div
              key={p.id}
              className={`liquid-card p-5 space-y-4 transition-all duration-200 ${
                isChampion ? "ring-2 ring-amber-400/80 bg-white/10" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{p.avatar}</span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-lg">{p.name}</h3>
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-extrabold ${badge.style}`}>
                        {badge.label}
                      </span>
                    </div>
                    {evalData?.archetypeTitle && (
                      <p className="text-xs font-bold text-[var(--accent-primary)]">{evalData.archetypeTitle}</p>
                    )}
                    <p className="text-xs opacity-75">
                      {room.config.mode === "keep_or_cut"
                        ? `${entry.keptItems.length} Kept · ${entry.cutItems.length} Cut · ${entry.rosterPoints} Item Pts`
                        : `${p.budget} pts left · Spent ${entry.totalSpent} pts · ${entry.rosterPoints} item pts`}{" "}
                      · {entry.votes} {entry.votes === 1 ? "vote" : "votes"}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[10px] uppercase tracking-wider opacity-70">Total Score</p>
                  <p className="text-2xl font-black text-[var(--accent-primary)]">
                    {entry.finalScore}
                  </p>
                  <p className="text-[10px] opacity-70">
                    {entry.rosterPoints} pts{entry.votes > 0 ? ` + ${entry.votes * 5} vote` : ""}
                  </p>
                </div>
                {room.config.mode === "keep_or_cut" && entry.cutItems.length > 0 && (
                  <p className="text-[11px] opacity-60 pt-1">
                    Cut: {entry.cutItems.map(({ item }) => `${item.title} (${item.pointValue ?? 75} pts)`).join(", ")}
                  </p>
                )}
              </div>

              {evalData?.verdict && (
                <div className="liquid-panel px-3.5 py-2.5 text-xs italic opacity-90 border border-white/10">
                  “{evalData.verdict}”
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider opacity-70">
                  {room.config.mode === "keep_or_cut" ? "Kept Hand:" : "Drafted Roster:"}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {room.config.mode === "keep_or_cut" ? (
                    entry.keptItems.map(({ item, autoAssigned }) => {
                      const itemEval = evalData?.itemScores?.[item.id];
                      const pts = item.pointValue ?? 75;
                      return (
                        <div key={item.id} className="liquid-panel p-3 text-xs border border-[var(--accent-keep)]/30 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-extrabold text-[var(--accent-keep)] line-clamp-1">
                              {item.title}
                              {autoAssigned && <span className="ml-1 text-[10px] opacity-70">(Auto)</span>}
                            </p>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 shrink-0">
                              💎 {pts} pts
                            </span>
                          </div>
                          <p className="opacity-75 line-clamp-1">{item.subtitle}</p>
                          <div className="flex items-center justify-between text-[10px] opacity-65 pt-0.5">
                            <span>{itemEval?.note || item.contextTag}</span>
                            {itemEval?.source && <span>{itemEval.source}</span>}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    p.purchasedItems.map((item) => {
                      const itemEval = evalData?.itemScores?.[item.id];
                      const pts = item.pointValue ?? 75;
                      return (
                        <div key={item.id} className="liquid-panel p-3 text-xs border border-[var(--accent-primary)]/20 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-extrabold line-clamp-1">{item.title}</p>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 shrink-0">
                              💎 {pts} pts
                            </span>
                          </div>
                          <p className="opacity-75 line-clamp-1">{item.subtitle}</p>
                          <div className="flex items-center justify-between mt-1 text-[10px] font-semibold">
                            <span className="opacity-70">{itemEval?.source || item.contextTag || "Won Card"}</span>
                            <span className="text-[var(--accent-primary)]">Paid {item.soldPrice} pts</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                {room.config.mode === "keep_or_cut" && entry.cutItems.length > 0 && (
                  <p className="text-[11px] opacity-60 pt-1">
                    Cut: {entry.cutItems.map(({ item }) => `${item.title} (${item.pointValue ?? 75} pts)`).join(", ")}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {me?.isHost && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleReset}
            className="spring-tap px-6 py-3 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white"
          >
            Return to Lobby & Play Again
          </button>
        </div>
      )}
    </div>
  );
}
