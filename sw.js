/**
 * sw.js - Service Worker Oficial • Otimiza Férias (UFBA)
 * Versão 3.7.11 - Redesign completo: divisão visível sem repetições, mini-calendário sempre visível e clicável, matriz de comparação responsiva e texto livre de jargões
 */

const CACHE_NAME = 'otimiza-ferias-v3.7.11';

const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './vendor/styles.css',
  './vendor/lucide.min.js',
  './vendor/confetti.min.js',
  './js/app.js',
  './js/holidays.js',
  './js/optimizer.js',
  './js/ribbon.js',
  './js/mini-calendar.js',
  './js/tags.js',
  './js/render.js'
];

// Instalação do Service Worker e pré-cache atualizado (ignorando cache HTTP antigo)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        STATIC_ASSETS.map((asset) => {
          return fetch(new Request(asset, { cache: 'reload', credentials: 'same-origin' }))
            .then((response) => {
              if (response && response.status === 200 && response.type === 'basic' && !response.redirected) {
                return cache.put(asset, response);
              }
            })
            .catch(() => {
              // Ignora falhas individuais de pré-cache sem travar a ativação
            });
        })
      );
    }).then(() => self.skipWaiting())
  );
});

// Ativação e limpeza de versões anteriores de cache
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Estratégia de interceptação:
// 1. Ativos locais da aplicação (mesma origem): Network-First com atualização de cache e fallback offline
// 2. Recursos externos (Google Fonts): Cache-First com Stale-While-Revalidate
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Ignora requisições que não sejam GET
  if (req.method !== 'GET') return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic' && !networkResponse.redirected) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => {
        return caches.match(req).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          if (req.headers.get('accept')?.includes('text/html')) {
            return caches.match('./index.html');
          }
        });
      })
    );
    return;
  }

  // Recursos externos (ex: Google Fonts): Cache-First com revalidação em segundo plano
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(req).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, networkResponse);
            });
          }
        }).catch(() => {
          // Em modo offline, falha de rede silenciosa é esperada e segura
        });
        return cachedResponse;
      }

      return fetch(req).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'error' || networkResponse.redirected) {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(req, responseToCache);
        });
        return networkResponse;
      }).catch(() => undefined);
    })
  );
});
