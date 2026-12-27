"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SerwistProvider } from "@serwist/turbopack/react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { flushQueue, listQueued, QUEUE_EVENT } from "@/lib/offline-queue";

/* Envia a fila ao abrir o app e ao voltar a conexão, e avisa o que falta. */
export function OfflineSync({
  userId,
  precache = [],
  children,
}: {
  userId: string;
  precache?: string[];
  children: ReactNode;
}) {
  const [pending, setPending] = useState<{ waiting: number; errors: string[] }>({
    waiting: 0,
    errors: [],
  });

  useEffect(() => {
    async function refresh() {
      const own = (await listQueued()).filter((item) => item.userId === userId);
      setPending({
        waiting: own.filter((item) => !item.error).length,
        errors: own.flatMap((item) => (item.error ? [item.error] : [])),
      });
    }
    const flush = () => void flushQueue(userId);
    const update = () => void refresh();
    window.addEventListener("online", flush);
    window.addEventListener(QUEUE_EVENT, update);
    flush();
    return () => {
      window.removeEventListener("online", flush);
      window.removeEventListener(QUEUE_EVENT, update);
    };
  }, [userId]);

  /* Deixa as chamadas de hoje prontas para abrir sem conexão. */
  const list = precache.join("\n");
  useEffect(() => {
    if (!list || !("caches" in window) || !navigator.onLine) return;
    void caches.open("pages").then((cache) => cache.addAll(list.split("\n")).catch(() => {}));
  }, [list]);

  return (
    <SerwistProvider swUrl="/serwist/sw.js" reloadOnOnline={false}>
      {pending.waiting > 0 && (
        <Alert role="status">
          <AlertDescription>
            {pending.waiting} {pending.waiting === 1 ? "chamada" : "chamadas"} no aparelho,
            aguardando conexão.
          </AlertDescription>
        </Alert>
      )}
      {pending.errors.map((message, index) => (
        <Alert key={index} variant="destructive">
          <AlertDescription>Uma chamada não foi aceita: {message}</AlertDescription>
        </Alert>
      ))}
      {children}
    </SerwistProvider>
  );
}
