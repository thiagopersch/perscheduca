import { z } from "zod";
import { isoDate } from "@/lib/fields";

export const announcementSchema = z.object({
  /* "school:<id>" para a escola toda ou "class:<id>" para uma turma. */
  target: z.string().regex(/^(school|class):[0-9a-f-]{36}$/, "Escolha o público."),
  title: z.string().trim().min(3, "Informe o título.").max(150),
  body: z.string().trim().min(3, "Escreva o comunicado.").max(4000),
});

export const approvalSchema = z.object({
  classGroupId: z.uuid("Escolha a turma."),
  effectiveOn: isoDate,
});

/* O servidor envia para este endereço: só os serviços de push dos navegadores. */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  "notify.windows.com",
];

export const subscriptionSchema = z.object({
  endpoint: z.url().refine((value) => {
    const { protocol, hostname } = new URL(value);
    return (
      protocol === "https:" &&
      PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
    );
  }, "Endereço de notificação não reconhecido."),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
