const CACHE_NAME = "bidbox-v4";

self.addEventListener("install", () => {
  // Waits until user taps "Update Now"
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Network-first pass-through for live Firestore rooms
});