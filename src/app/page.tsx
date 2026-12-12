"use client";

import { useState, useEffect } from "react";
import { RoomDocument } from "@/types/game";
import { AVATAR_POOL } from "@/lib/id";
import { createInitialRoom, addPlayerToRoom } from "@/lib/gameEngine";
import {
  saveRoom,
  loadRoom,
  subscribeToRoom,
  getStoredPlayerSession,
  setStoredPlayerSession,
} from "@/lib/roomStore";
import { TopBar } from "@/components/TopBar";
import { LobbyView } from "@/components/LobbyView";
import { AuctionView } from "@/components/AuctionView";
import { KeepOrCutView } from "@/components/KeepOrCutView";
import { ResultsView } from "@/components/ResultsView";

export default function HomePage() {
  const [room, setRoom] = useState<RoomDocument | null>(null);
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_POOL[0]);
  const [joinCode, setJoinCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room")?.trim().toUpperCase();
    if (!urlRoom) return;
    setJoinCode(urlRoom);
    const saved = getStoredPlayerSession(urlRoom);
    if (!saved) return;
    loadRoom(urlRoom).then((existing) => {
      if (existing && existing.players[saved.playerId]) {
        setRoom(existing);
        setCurrentPlayerId(saved.playerId);
      }
    });
  }, []);

  useEffect(() => {
    if (!room?.code) return;
    const unsub = subscribeToRoom(room.code, (updated) => {
      if (updated) setRoom(updated);
    });
    return unsub;
  }, [room?.code]);

  const handleCreateRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const { room: newRoom, hostId } = createInitialRoom(playerName.trim() || "Host", selectedAvatar);
      await saveRoom(newRoom);
      setStoredPlayerSession(newRoom.code, {
        playerId: hostId,
        playerName: newRoom.players[hostId].name,
        avatar: selectedAvatar,
      });
      window.history.replaceState(null, "", `?room=${newRoom.code}`);
      setCurrentPlayerId(hostId);
      setRoom(newRoom);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not create room");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setErrorMsg("Enter a valid 6-character room code.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const existing = await loadRoom(code);
      if (!existing) throw new Error("Room not found. Check the code and try again.");
      const { room: updated, playerId } = addPlayerToRoom(existing, playerName.trim() || "Player", selectedAvatar);
      await saveRoom(updated);
      setStoredPlayerSession(code, {
        playerId,
        playerName: updated.players[playerId].name,
        avatar: updated.players[playerId].avatar,
      });
      window.history.replaceState(null, "", `?room=${code}`);
      setCurrentPlayerId(playerId);
      setRoom(updated);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not join room");
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    if (room?.code) setStoredPlayerSession(room.code, null);
    window.history.replaceState(null, "", window.location.pathname);
    setRoom(null);
    setCurrentPlayerId(null);
  };

  return (
    <main className="min-h-screen">
      <TopBar room={room} currentPlayerId={currentPlayerId} onLeaveRoom={handleLeaveRoom} />

      {!room || !currentPlayerId ? (
        <div className="max-w-md mx-auto px-4 pt-6 pb-20 space-y-5">
          <header className="space-y-1.5 px-1">
            <h1 className="text-4xl font-extrabold tracking-tight">BidBox</h1>
            <p className="text-sm opacity-80">
              Create a private room, share the 6-letter code, and draft live with friends.
            </p>
          </header>

          <section className="liquid-panel p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold opacity-80 block">Your Nickname</label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter name (defaults to Host)"
                className="liquid-input w-full px-4 py-3 text-base"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold opacity-80 block">Choose Avatar</label>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {AVATAR_POOL.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setSelectedAvatar(av)}
                    className={`${selectedAvatar === av ? "liquid-pill-active" : "liquid-pill"} spring-tap text-xl px-3.5 py-2 shrink-0`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="liquid-panel p-5 space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateRoom}
              className="spring-tap w-full py-3.5 rounded-2xl font-bold text-base bg-[var(--accent-primary)] text-white disabled:opacity-50"
            >
              {busy ? "Creating..." : "Create Private Room"}
            </button>

            <div className="flex items-center gap-3 opacity-60 text-xs">
              <div className="h-px flex-1 bg-current opacity-30" />
              <span>OR JOIN EXISTING ROOM</span>
              <div className="h-px flex-1 bg-current opacity-30" />
            </div>

            <div className="flex gap-2.5">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                className="liquid-input flex-1 px-4 py-3 font-mono font-bold tracking-widest uppercase text-base"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleJoinRoom}
                className="liquid-pill-active spring-tap px-6 py-3 font-bold text-sm shrink-0"
              >
                Join
              </button>
            </div>

            {errorMsg && <p className="text-xs font-semibold text-[#FF453A]">{errorMsg}</p>}
          </section>
        </div>
      ) : room.phase === "lobby" ? (
        <LobbyView room={room} currentPlayerId={currentPlayerId} onRoomMutated={setRoom} />
      ) : room.phase === "playing" ? (
        room.config.mode === "keep_or_cut" ? (
          <KeepOrCutView room={room} currentPlayerId={currentPlayerId} onRoomMutated={setRoom} />
        ) : (
          <AuctionView room={room} currentPlayerId={currentPlayerId} onRoomMutated={setRoom} />
        )
      ) : (
        <ResultsView room={room} currentPlayerId={currentPlayerId} onRoomMutated={setRoom} />
      )}
    </main>
  );
}