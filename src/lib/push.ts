import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { env } from "@/lib/env";
import { describeError, logger } from "@/lib/logger";

export function pushPublicKey() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = env();
  return VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY ? VAPID_PUBLIC_KEY : null;
}

/* Devolve "gone" quando o navegador cancelou a inscrição. */
export async function sendPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: { title: string; url: string },
): Promise<"sent" | "gone" | "failed"> {
  const publicKey = pushPublicKey();
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT, MAIL_FROM } = env();
  if (!publicKey || !VAPID_PRIVATE_KEY) return "failed";
  const address = MAIL_FROM.match(/<(.+)>/)?.[1] ?? MAIL_FROM;
  try {
    await sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
      {
        vapidDetails: {
          subject: VAPID_SUBJECT ?? `mailto:${address}`,
          publicKey,
          privateKey: VAPID_PRIVATE_KEY,
        },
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
