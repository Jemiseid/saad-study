/* Service Worker for Saad Hasan Ibrahim Study Website (Offline PWA) */
'use strict';

var CACHE_NAME = 'saad-study-pwa-v5';

var CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/main.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Google Fonts are loaded from these origins.
var FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

function isFontRequest(url) {
  return FONT_ORIGINS.some(function (origin) {
    return url.indexOf(origin) === 0;
  });
}

function cacheable(response) {
  // Cross-origin font responses are 'cors'; opaque (no-cors) responses have status 0.
  return !!response && (response.ok || response.type === 'opaque');
}

function offlineFallback(request) {
  if (request.mode === 'navigate') {
    return caches.match('./index.html').then(function (cached) {
      if (cached) return cached;
      return caches.match('./');
    });
  }
  return new Response('', { status: 503, statusText: 'Offline' });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(CORE_ASSETS.map(function (url) {
        return fetch(url, { cache: 'reload' }).then(function (response) {
          if (response && response.ok) return cache.put(url, response);
        }).catch(function () {});
      }));
    }).then(function () {
      // Pre-cache the Google Fonts stylesheet so its CSS (and font URLs) are available offline.
      return caches.open(CACHE_NAME).then(function (cache) {
        var fontCssUrl = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;500;600;700;800&display=swap';
        return fetch(fontCssUrl, { mode: 'cors' }).then(function (response) {
          if (response && response.ok) return cache.put(fontCssUrl, response);
        }).catch(function () {});
      });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isFreshFirst(request) {
  try {
    if (request.mode === 'navigate') return true;
    var path = new URL(request.url).pathname;
    return path.endsWith('index.html') || path.endsWith('manifest.json');
  } catch (e) {
    return false;
  }
}

function handleFreshFirst(request) {
  return fetch(request, { cache: 'no-cache' }).then(function (response) {
    if (cacheable(response) && response.type === 'basic') {
      var clone = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(request, clone); });
    }
    return response;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      return offlineFallback(request);
    });
  });
}

function handleCacheFirst(request) {
  return caches.match(request).then(function (cached) {
    if (cached) return cached;
    return fetch(request).then(function (response) {
      if (cacheable(response)) {
        var clone = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, clone); });
      }
      return response;
    }).catch(function () {
      return offlineFallback(request);
    });
  });
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var reqUrl = event.request.url || '';
  if (reqUrl.indexOf('http://') !== 0 && reqUrl.indexOf('https://') !== 0) return;

  // Cache Google Fonts (stylesheet + font files) with cache-first so they work offline.
  if (isFontRequest(reqUrl)) {
    event.respondWith(handleCacheFirst(event.request));
    return;
  }

  if (isFreshFirst(event.request)) {
    event.respondWith(handleFreshFirst(event.request));
  } else {
    event.respondWith(handleCacheFirst(event.request));
  }
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
