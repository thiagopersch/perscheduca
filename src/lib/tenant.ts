import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

export type TenantTransaction = Prisma.TransactionClient;

/*
 * Abre uma transação com a rede definida para o RLS.
 * O set_config com `true` vale só até o fim da transação, então a conexão
 * volta limpa para o pool. O tenantId vem sempre da sessão, nunca do navegador.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantTransaction) => Promise<T>,
  /* Só para operações em lote, como a importação. */
  options?: { timeout: number },
): Promise<T> {
  const id = z.uuid().parse(tenantId);
  return getDb().$transaction(async (tx) => {
    await tx.$executeRaw`select set_config('app.tenant_id', ${id}, true)`;
    return fn(tx);
  }, options);
}
