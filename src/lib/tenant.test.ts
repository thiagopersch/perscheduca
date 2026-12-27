import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { withTenant } from "@/lib/tenant";
import { admin, createTenant } from "../../test/database";

let tenantA: string;
let tenantB: string;
let invitationB: string;

function invitation(tenantId: string) {
  return {
    tenantId,
    email: "convidado@exemplo.test",
    role: "SECRETARY" as const,
    tokenHash: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 60_000),
  };
}

beforeAll(async () => {
  tenantA = (await createTenant()).id;
  tenantB = (await createTenant()).id;
  invitationB = (await admin.invitation.create({ data: invitation(tenantB) })).id;
});

afterAll(async () => {
  await admin.$disconnect();
  await getDb().$disconnect();
});

describe("isolamento entre redes", () => {
  it("a rede A não lê dados da rede B", async () => {
    const found = await withTenant(tenantA, async (tx) => ({
      tenant: await tx.tenant.findUnique({ where: { id: tenantB } }),
      invitation: await tx.invitation.findUnique({ where: { id: invitationB } }),
      others: await tx.invitation.count({ where: { tenantId: tenantB } }),
    }));

    expect(found).toEqual({ tenant: null, invitation: null, others: 0 });
  });

  it("a rede A não inclui dados na rede B", async () => {
    await expect(
      withTenant(tenantA, (tx) => tx.invitation.create({ data: invitation(tenantB) })),
    ).rejects.toThrow(/row-level security/i);
  });

  it("a rede A não altera nem apaga dados da rede B", async () => {
    const result = await withTenant(tenantA, async (tx) => ({
      updated: (await tx.invitation.updateMany({ data: { revokedAt: new Date() } })).count,
      deleted: (await tx.invitation.deleteMany({ where: { id: invitationB } })).count,
    }));

    expect(result).toEqual({ updated: 0, deleted: 0 });
    const untouched = await admin.invitation.findUnique({ where: { id: invitationB } });
    expect(untouched?.revokedAt).toBeNull();
  });

  it("a rede A não move um registro próprio para a rede B", async () => {
    await expect(
      withTenant(tenantA, async (tx) => {
        const own = await tx.invitation.create({ data: invitation(tenantA) });
        return tx.invitation.update({ where: { id: own.id }, data: { tenantId: tenantB } });
      }),
    ).rejects.toThrow(/row-level security/i);
  });

  it("sem rede definida nada é visível, mesmo em conexão reaproveitada", async () => {
    await withTenant(tenantB, (tx) => tx.invitation.count());

    expect(await getDb().invitation.count()).toBe(0);
    expect(await getDb().tenant.count()).toBe(0);
  });

  it("recusa identificador de rede inválido", async () => {
    await expect(withTenant("' or 1=1", (tx) => tx.tenant.count())).rejects.toThrow();
  });
});

describe("auditoria", () => {
  it("fica restrita à rede e não pode ser alterada nem apagada", async () => {
    const entry = {
      tenantId: tenantA,
      actorUserId: null,
      action: "test.created" as const,
      entity: "Test",
      entityId: "1",
    };
    await withTenant(tenantA, (tx) => recordAudit(tx, entry));

    expect(await withTenant(tenantB, (tx) => tx.auditLog.count())).toBe(0);
    await expect(withTenant(tenantA, (tx) => tx.auditLog.deleteMany())).rejects.toThrow(
      /permission denied/i,
    );
    await expect(
      withTenant(tenantA, (tx) => tx.auditLog.updateMany({ data: { action: "x.y" } })),
    ).rejects.toThrow(/permission denied/i);
  });
});

describe("configuração do banco", () => {
  it("o usuário da aplicação não é dono das tabelas nem ignora RLS", async () => {
    const rows = await getDb().$queryRaw<{ bypass: boolean; superuser: boolean; owned: bigint }[]>`
      select pg_roles.rolbypassrls as bypass,
             pg_roles.rolsuper as superuser,
             (select count(*) from pg_tables where pg_tables.tableowner = current_user) as owned
      from pg_roles
      where pg_roles.rolname = current_user
    `;

    expect(rows).toEqual([{ bypass: false, superuser: false, owned: 0n }]);
  });

  it("toda tabela com tenant_id tem RLS e política", async () => {
    const unprotected = await admin.$queryRaw<{ table_name: string }[]>`
      select information_schema.columns.table_name::text as table_name
      from information_schema.columns
      join pg_class on pg_class.relname = information_schema.columns.table_name
      join pg_namespace on pg_namespace.oid = pg_class.relnamespace
        and pg_namespace.nspname = information_schema.columns.table_schema
      where information_schema.columns.table_schema = 'public'
        and information_schema.columns.column_name = 'tenant_id'
        and (
          not pg_class.relrowsecurity
          or not exists (select 1 from pg_policies
                         where pg_policies.schemaname = 'public'
                           and pg_policies.tablename = information_schema.columns.table_name)
        )
    `;

    /* memberships é lida antes de existir rede; o acesso é só pelo módulo identity. */
    expect(unprotected.map((row) => row.table_name)).toEqual(["memberships"]);
  });
});
