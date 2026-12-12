"use client";

import { useState, useEffect } from "react";
import { RoomDocument } from "@/types/game";
import { isCloudSyncEnabled } from "@/lib/roomStore";

interface TopBarProps {
  room: RoomDocument | null;
  currentPlayerId: string | null;
  onLeaveRoom: () => void;
}

export function TopBar({ room, onLeaveRoom }: TopBarProps) {
  const [dark, setDark] = useState(true);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("draftglass_theme");
    const isDark = savedTheme ? savedTheme === "dark" : true;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    setApiKeyInput(localStorage.getItem("draftglass_gemini_key") || "");
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem("draftglass_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  const saveKey = () => {
    const trimmed = apiKeyInput.trim();
    if (trimmed) localStorage.setItem("draftglass_gemini_key", trimmed);
    else localStorage.removeItem("draftglass_gemini_key");
    setShowKeyModal(false);
  };

  const copyCode = async () => {
    if (!room) return;
    await navigator.clipboard?.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const cloud = isCloudSyncEnabled();

  return (
    <>
      <header className="sticky top-3 z-40 max-w-2xl mx-auto px-4">
        <div className="liquid-dock px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-extrabold tracking-tight text-base">BidBox</span>
            <span className="liquid-pill px-2.5 py-0.5 text-[11px] flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${cloud ? "bg-emerald-400" : "bg-amber-400"}`} />
              {cloud ? "Cloud Live" : "Local Sync"}
            </span>
          </div>

          {room && (
            <button type="button" onClick={copyCode} className="liquid-pill spring-tap px-3 py-1 font-mono text-xs font-bold tracking-widest">
              {copied ? "COPIED" : room.code}
            </button>
          )}

          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setShowKeyModal(true)} className="liquid-pill spring-tap px-3 py-1.5 text-xs font-semibold">
              AI Key
            </button>
            <button type="button" onClick={toggleTheme} className="liquid-pill spring-tap px-3 py-1.5 text-xs font-semibold">
              {dark ? "Light" : "Dark"}
            </button>
            {room && (
              <button type="button" onClick={onLeaveRoom} className="liquid-pill spring-tap px-3 py-1.5 text-xs font-semibold text-[#FF453A]">
                Leave
              </button>
            )}
          </div>
        </div>
      </header>

      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/40">
          <div className="liquid-panel w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Optional Gemini AI Key</h3>
              <button type="button" onClick={() => setShowKeyModal(false)} className="liquid-pill px-3 py-1 text-xs">
                Close
              </button>
            </div>
            <p className="text-xs opacity-80">
              Leave blank to use built-in curated packs, or paste a free Google AI Studio key for unlimited custom themes.
            </p>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="liquid-input w-full px-3.5 py-2.5 text-sm"
            />
            <button type="button" onClick={saveKey} className="spring-tap w-full py-2.5 rounded-2xl font-bold text-sm bg-[var(--accent-primary)] text-white">
              Save Key
            </button>
          </div>
        </div>
      )}
    </>
  );
}