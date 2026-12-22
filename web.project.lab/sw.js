"use strict";

const CACHE_NAME = "creative-cache-v2";

const FILES_TO_CACHE = [
    "/",
    "/about",
    "/HTMLPage.htm",
    "/style.css",
    "/script.js",
    "/manifest.json",
    "/myphoto.jpg",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/images/drawing.jpg",
    "/images/ceramics.jpg",
    "/images/photography.jpg",
    "/images/design.jpg",
    "/images/gussi_caffe.jpg",
    "/images/izymryd.jpg",
    "/images/lager_sad.jpg",
    "/images/nabereg.jpg",
    "/images/siniy_ytes.jpg",
    "/images/tcsk.jpg",
    "/pwa.js"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            console.log("Кэширование файлов");
            return cache.addAll(FILES_TO_CACHE);
        })
    );

    self.skipWaiting();
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const url = new URL(event.request.url);

    if (url.pathname.startsWith("/api/") ||
        event.request.method !== "GET" ||
        url.origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            if (cachedResponse) {
                return cachedResponse;
            }

            return fetch(event.request);
        })
    );
});