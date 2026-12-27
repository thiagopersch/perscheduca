import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { describeError, logger } from "@/lib/logger";

/* Devolve "gone" quando o navegador cancelou a inscrição. */
export async function sendPush(
  config: { publicKey: string; privateKey: string; subject: string },
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: { title: string; url: string },
): Promise<"sent" | "gone" | "failed"> {
  try {
    await sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
      {
        vapidDetails: config,
        timeout: 10_000,
      },
    );
    return "sent";
  } catch (error) {
    if (error instanceof WebPushError && [404, 410].includes(error.statusCode)) return "gone";
    logger.error("push.failed", describeError(error));
    return "failed";
  }
}
