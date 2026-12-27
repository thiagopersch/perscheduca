import "server-only";
import { getQueue } from "@/lib/queue";
import { NOTIFY_QUEUE, notifyAnnouncement } from "./service";

export async function startNotificationWorker() {
  const queue = await getQueue();
  await queue.createQueue(NOTIFY_QUEUE);
  await queue.work<{ tenantId: string; announcementId: string }>(NOTIFY_QUEUE, async (jobs) => {
    for (const job of jobs) await notifyAnnouncement(job.data.tenantId, job.data.announcementId);
  });
}
