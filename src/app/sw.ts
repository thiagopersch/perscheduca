/// <reference lib="webworker" />
import { CacheFirst, ExpirationPlugin, NetworkFirst, Serwist } from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

/* Em desenvolvimento os arquivos mudam sem mudar de nome: o cache serviria código velho. */
const isDevelopment = process.env.NODE_ENV === "development";
if (isDevelopment) {
  self.addEventListener("activate", (event) => event.waitUntil(caches.delete("static")));
}

/*
 * Guarda só o necessário para a chamada sem conexão: os arquivos do app e as
 * telas do professor. Nenhuma outra tela nem API fica no aparelho.
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin && request.mode === "navigate" && /^\/(professor|aulas)/.test(url.pathname),
      handler: new NetworkFirst({ cacheName: "pages", networkTimeoutSeconds: 4 }),
    },
    {
      matcher: ({ sameOrigin, url }) =>
        !isDevelopment && sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: "static",
        plugins: [new ExpirationPlugin({ maxEntries: 200 })],
      }),
    },
  ],
});

serwist.addEventListeners();

/* Avisos de comunicado: título genérico, sem dados de aluno. */
self.addEventListener("push", (event) => {
  const data = event.data?.json() as { title: string; url: string } | undefined;
  if (!data) return;
  event.waitUntil(
    self.registration.showNotification(data.title, { icon: "/icon.svg", data: data.url }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(String(event.notification.data)));
});
