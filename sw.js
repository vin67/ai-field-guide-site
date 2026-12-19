// SPDX-License-Identifier: MIT
// sw.js, written by tools/offline.py: do not edit; rebuild instead.
// Keeps a copy of every file in this site so it can be read offline. Network
// first, copy second; never stores a redirect, a sign-in page or an error.
'use strict';

const PREFIX = "fg-offline-ai-field-guide-";
const CACHE = PREFIX + "72d169e116b2";
const FILES = [
  "./",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
  "index.html",
  "manifest.webmanifest",
  "skill-creator-report-2026-12-18.html"
];
const KEEP = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
const WAIT_MS = 6000;   // on a weak connection, show the copy after this long

/** A response worth keeping: a plain same-origin 200, not a redirect or a sign-in page. */
const keepable = (res) => res && res.ok && res.status === 200 && res.type === 'basic' && !res.redirected;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      for (const file of FILES) {
        const res = await fetch(file, { cache: 'reload', credentials: 'include', redirect: 'manual' });
        if (!keepable(res)) throw new Error(`offline copy not updated: ${file} answered ${res.status || 'with a redirect'}`);
        await cache.put(new URL(file, self.registration.scope).href, res);
      }
    } catch (error) {
      await caches.delete(CACHE);   // keep the last complete copy, not half of a new one
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

/** The cache key for a request: the address without its query, as listed in FILES. */
const keyFor = (request) => {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const key = keyFor(request);
  if (!KEEP.has(key) && request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const copy = () => cache.match(key).then((hit) => hit || (request.mode === 'navigate' ? cache.match(new URL('./', self.registration.scope).href) : undefined));
    const network = fetch(request).then((res) => {
      if (keepable(res) && KEEP.has(key)) cache.put(key, res.clone());
      return res;
    });
    network.catch(() => {});   // handled below; this only stops an early copy leaving it unhandled
    const slow = new Promise((resolve) => setTimeout(resolve, WAIT_MS)).then(copy);
    try {
      const first = await Promise.race([network, slow]);
      return first || await network;
    } catch (error) {
      const hit = await copy();
      if (hit) return hit;
      throw error;
    }
  })());
});
