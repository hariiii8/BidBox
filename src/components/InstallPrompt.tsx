"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          if (reg.waiting) {
            setWaitingWorker(reg.waiting);
          }
          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener("statechange", () => {
              if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                setWaitingWorker(newWorker);
              }
            });
          });
        })
        .catch(() => {});

      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);

    const ua = window.navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua)) setShowIosGuide(true);

    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  };

  const handleUpdate = () => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  if (waitingWorker) {
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
        <div className="liquid-panel p-3.5 flex items-center justify-between gap-3 border border-[var(--accent-primary)]/50 shadow-lg">
          <div className="space-y-0.5">
            <p className="text-xs font-bold">New Update Ready</p>
            <p className="text-[11px] opacity-75">Tap to load the latest version of BidBox.</p>
          </div>
          <button
            type="button"
            onClick={handleUpdate}
            className="spring-tap px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--accent-primary)] text-white shrink-0"
          >
            Update Now
          </button>
        </div>
      </div>
    );
  }

  if (dismissed || (!deferredPrompt && !showIosGuide)) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
      <div className="liquid-panel p-4 flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-sm font-bold">Install BidBox App</p>
          <p className="text-xs opacity-75">
            {deferredPrompt
              ? "Add to your home screen for full-screen gameplay."
              : "Tap Share → Add to Home Screen to install."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className="spring-tap px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--accent-primary)] text-white"
            >
              Install
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="liquid-pill spring-tap px-2.5 py-2 text-xs font-semibold"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}