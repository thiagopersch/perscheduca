import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  /* Criptografa os segredos das integrações. Gere com: openssl rand -hex 32 */
  APP_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/* Lido no primeiro uso para que o build não precise das variáveis de produção. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${names}`);
  }
  cached = parsed.data;
  return cached;
}
