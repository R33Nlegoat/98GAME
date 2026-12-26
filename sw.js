// Service worker minimal : il rend le site installable. Il laisse toujours passer par le réseau,
// pour que les salons et le jeu restent à jour.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
