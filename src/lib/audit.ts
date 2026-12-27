import type { TenantTransaction } from "@/lib/tenant";

export type AuditEntry = {
  tenantId: string;
  actorUserId: string | null;
  action: `${string}.${string}`;
  entity: string;
  entityId: string;
  /* Somente códigos e identificadores. Nunca nome, e-mail, documento ou nota. */
  metadata?: Record<string, string | number | boolean>;
};

/* Recebe a transação da operação: ou grava tudo, ou nada. */
export async function recordAudit(tx: TenantTransaction, entry: AuditEntry): Promise<void> {
  await tx.auditLog.create({ data: entry });
}
