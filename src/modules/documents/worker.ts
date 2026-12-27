import "server-only";
import { getQueue } from "@/lib/queue";
import { BATCH_QUEUE, processBatch } from "./service";

export async function startDocumentWorker() {
  const queue = await getQueue();
  await queue.createQueue(BATCH_QUEUE);
  await queue.work<{ tenantId: string; batchId: string }>(BATCH_QUEUE, async (jobs) => {
    for (const job of jobs) await processBatch(job.data.tenantId, job.data.batchId);
  });
}
