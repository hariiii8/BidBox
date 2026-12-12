"use client";

import { useState } from "react";
import { RoomDocument } from "@/types/game";
import { computeResultsSummary, submitPeerVote, returnToLobby } from "@/lib/gameEngine";
import { mutateRoom } from "@/lib/roomStore";

interface ResultsViewProps {
  room: RoomDocument;
  currentPlayerId: string;
  onRoomMutated: (next: RoomDocument) => void;
}

export function ResultsView({ room, currentPlayerId, onRoomMutated }: ResultsViewProps) {
  const [busy, setBusy] = useState(false);
  const me = room.players[currentPlayerId];
  const summary = computeResultsSummary(room);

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

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight">Draft Complete!</h1>
        <p className="text-sm opacity-80">Review draft rosters and vote for the MVP</p>
      </div>

      {/* Peer Voting Panel */}
      {!hasVoted && (
        <section className="liquid-panel p-5 space-y-3">
          <h3 className="font-bold text-xs uppercase tracking-wider opacity-85">Vote for the Best Roster</h3>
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

      {/* Leaderboard Standings with Physical Cards Grid */}
      <section className="space-y-5">
        <h2 className="text-xl font-extrabold">Final Standings</h2>
        {summary.standings.map((entry) => {
          const p = entry.player;
          const isWinner = summary.standings[0].player.id === p.id;

          return (
            <div
              key={p.id}
              className={`liquid-card p-5 space-y-4 transition-all duration-200 ${
                isWinner ? "ring-2 ring-[var(--accent-primary)] bg-white/10" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{p.avatar}</span>
                  <div>
                    <h3 className="font-bold text-base flex items-center gap-2">
                      {p.name}
                      {isWinner && <span className="text-xs bg-amber-400 text-black px-2.5 py-0.5 rounded-full font-bold">🏆 MVP</span>}
                    </h3>
                    <p className="text-xs opacity-75">
                      {room.config.mode === "keep_or_cut"
                        ? `${entry.keptItems.length} Kept · ${entry.cutItems.length} Cut`
                        : `${p.budget} pts left · Spent ${entry.totalSpent} pts`}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs opacity-70">Votes</p>
                  <p className="text-lg font-extrabold">{entry.votes}</p>
                </div>
              </div>

              {/* Roster Cards Grid */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider opacity-70">Roster Collection:</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {room.config.mode === "keep_or_cut" ? (
                    entry.keptItems.map(({ item }) => (
                      <div key={item.id} className="liquid-panel p-3 text-xs border border-[var(--accent-keep)]/30">
                        <p className="font-extrabold text-[var(--accent-keep)]">{item.title}</p>
                        <p className="opacity-75">{item.subtitle}</p>
                        {item.contextTag && <span className="text-[10px] opacity-60 mt-1 block">{item.contextTag}</span>}
                      </div>
                    ))
                  ) : (
                    p.purchasedItems.map((item) => (
                      <div key={item.id} className="liquid-panel p-3 text-xs border border-[var(--accent-primary)]/20">
                        <p className="font-extrabold">{item.title}</p>
                        <p className="opacity-75">{item.subtitle}</p>
                        <div className="flex items-center justify-between mt-1 text-[10px] font-semibold text-[var(--accent-primary)]">
                          <span>{item.contextTag || "Won Card"}</span>
                          <span>{item.soldPrice} pts</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Restart Game Actions */}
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