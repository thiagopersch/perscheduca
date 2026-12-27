/* Roda uma vez quando o servidor sobe: liga o consumidor da fila. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startDocumentWorker } = await import("@/modules/documents/worker");
  const { describeError, logger } = await import("@/lib/logger");
  /* Sem banco, o app sobe assim mesmo; a fila liga no primeiro pedido. */
  const { startNotificationWorker } = await import("@/modules/family/worker");
  Promise.all([startDocumentWorker(), startNotificationWorker()]).catch((error: unknown) => {
    logger.error("queue.start_failed", describeError(error));
  });
}
