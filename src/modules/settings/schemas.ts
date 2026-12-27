import { z } from "zod";

const required = (message: string) => z.string().trim().min(1, message).max(200);
/* Vazio significa "manter o segredo já guardado". */
const secret = z.string().max(500).default("");

export const emailSettingsSchema = z.object({
  host: required("Informe o servidor.").regex(/^[\w.-]+$/, "Só o nome do servidor, sem smtp://."),
  port: z.coerce.number().int().min(1, "Porta inválida.").max(65535, "Porta inválida."),
  secure: z.enum(["true", "false"], "Escolha a segurança."),
  user: z.string().trim().max(200).default(""),
  password: secret,
  from: required("Informe o remetente.").refine(
    (value) => z.email().safeParse(value.match(/<(.+)>/)?.[1] ?? value).success,
    "Use um e-mail ou o formato Nome <e-mail>.",
  ),
});

export const storageSettingsSchema = z.object({
  endpoint: z.url({ protocol: /^https?$/, error: "Informe a URL completa, com https://." }),
  region: z.string().trim().max(50).default(""),
  bucket: required("Informe o bucket."),
  accessKeyId: required("Informe o identificador da chave."),
  secretAccessKey: secret,
});

export const pushSettingsSchema = z.object({
  subject: z
    .string()
    .trim()
    .regex(/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/, "Use mailto:contato@dominio ou https://."),
});

export const paymentSettingsSchema = z.object({
  webhookSecret: z.string().min(32, "Use pelo menos 32 caracteres.").max(500),
});
