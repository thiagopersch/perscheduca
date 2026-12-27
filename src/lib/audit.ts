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

/* Atalho para ações feitas por uma pessoa na rede dela. */
export function recordAction(
  tx: TenantTransaction,
  actor: { tenantId: string; userId: string },
  action: AuditEntry["action"],
  entity: string,
  entityId: string,
  metadata?: AuditEntry["metadata"],
) {
  return recordAudit(tx, {
    tenantId: actor.tenantId,
    actorUserId: actor.userId,
    action,
    entity,
    entityId,
    metadata,
  });
}

/* Recebe a transação da operação: ou grava tudo, ou nada. */
export async function recordAudit(tx: TenantTransaction, entry: AuditEntry): Promise<void> {
  await tx.auditLog.create({ data: entry });
}
