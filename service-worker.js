/* Service Worker for Saad Hasan Ibrahim Study Website (Offline PWA) */
'use strict';

var CACHE_NAME = 'saad-study-pwa-v6';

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
  return !!response && (response.ok || response.type === 'opaque');
}

function fetchWithTimeout(input, init, ms) {
  return new Promise(function (resolve, reject) {
    var done = false;
    var timer = setTimeout(function () {
      if (!done) { done = true; reject(new Error('timeout')); }
    }, ms);
    fetch(input, init).then(function (response) {
      if (!done) { done = true; clearTimeout(timer); resolve(response); }
    }, function (err) {
      if (!done) { done = true; clearTimeout(timer); reject(err); }
    });
  });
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
        return fetchWithTimeout(url, { cache: 'reload' }, 8000).then(function (response) {
          if (response && response.ok) return cache.put(url, response);
        }).catch(function () {});
      }));
    }).then(function () {
      // Try to pre-cache the Google Fonts stylesheet, but never let it block install.
      return caches.open(CACHE_NAME).then(function (cache) {
        var fontCssUrl = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;500;600;700;800&display=swap';
        return fetchWithTimeout(fontCssUrl, { mode: 'cors' }, 4000).then(function (response) {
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
  return fetchWithTimeout(request, { cache: 'no-cache' }, 5000).then(function (response) {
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
