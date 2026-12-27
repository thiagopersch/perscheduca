"use client";

import type { SaveRollInput } from "@/modules/attendance/schemas";

/* Fila de chamadas no IndexedDB: nada se perde sem conexão. */
export type QueuedRoll = {
  /* Turma, disciplina e data: a chamada mais nova substitui a pendente. */
  id: string;
  userId: string;
  body: SaveRollInput & { key: string };
  /* Preenchido quando o servidor recusa; o professor precisa rever. */
  error?: string;
};

const STORE = "rolls";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("persch-offline", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = operation(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
  });
}

export const rollId = (input: { classGroupId: string; subjectId: string | null; date: unknown }) =>
  `${input.classGroupId}:${input.subjectId ?? ""}:${String(input.date)}`;

export const enqueue = (item: QueuedRoll) => run("readwrite", (store) => store.put(item));
export const findQueued = (id: string) =>
  run<QueuedRoll | undefined>("readonly", (store) => store.get(id));
export const listQueued = () => run<QueuedRoll[]>("readonly", (store) => store.getAll());

/* Só apaga se ninguém gravou uma versão mais nova enquanto o envio corria. */
async function settle(sent: QueuedRoll, error?: string) {
  const current = await findQueued(sent.id);
  if (current?.body.key !== sent.body.key) return;
  if (error) await enqueue({ ...current, error });
  else await run("readwrite", (store) => store.delete(sent.id));
}

export const QUEUE_EVENT = "persch:queue";

let flushing: Promise<void> | null = null;

async function send(userId: string) {
  for (const item of await listQueued()) {
    if (item.userId !== userId) continue;
    const response = await fetch("/api/sync/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item.body),
    });
    if (response.ok) await settle(item);
    else if (response.status === 422) {
      const { message } = (await response.json()) as { message: string };
      await settle(item, message);
    } else return; /* Sessão vencida ou servidor fora: tenta depois. */
  }
}

export function flushQueue(userId: string): Promise<void> {
  flushing ??= send(userId)
    .catch(() => undefined) /* Sem rede: continua na fila. */
    .finally(() => {
      flushing = null;
      window.dispatchEvent(new Event(QUEUE_EVENT));
    });
  return flushing;
}
