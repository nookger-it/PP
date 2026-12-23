// Minimal PWA Service Worker for Fresh Food Duty
// Enables native "Install App" prompt on Android Chrome / Desktop Edge & Chrome
// Strictly bypasses caching for all /api/ calls so live Supabase data is always fresh.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Always go straight to network for API and non-GET requests
  if (event.request.method !== "GET" || url.pathname.startsWith("/api/")) {
    return;
  }
  event.respondWith(fetch(event.request));
});
