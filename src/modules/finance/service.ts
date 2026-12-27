import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { today } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireActiveSchool } from "@/modules/school/service";
import { getUserEmail } from "@/modules/identity/service";
import { amountDue, discounted, effectiveDue } from "./calc";
import { hasValidSignature, paymentProvider, simulatedCharge } from "./provider";
import { contractSchema, feePlanSchema, monthSchema, paymentSchema } from "./schemas";
import { getWebhookSecret } from "@/modules/settings/service";

const Decimal = Prisma.Decimal;
const notFound = () => new DomainError("not_found", "Registro não encontrado.");
const day = (value: string) => new Date(`${value}T00:00:00Z`);

const withPlan = { contract: { include: { plan: true, student: true } } } as const;
type InvoiceWithPlan = Prisma.InvoiceGetPayload<{ include: typeof withPlan }>;

function due(invoice: InvoiceWithPlan, on: Date) {
  const { finePercent, interestPercent } = invoice.contract.plan;
  return amountDue(
    { amount: invoice.amount, dueDate: invoice.dueDate, finePercent, interestPercent },
    on,
  );
}

/* ---------- Planos e contratos ---------- */

export async function listFeePlans(actor: Actor) {
  authorize(actor, "finance.manage");
  return withTenant(actor.tenantId, async (tx) => ({
    schools: await tx.school.findMany({
      where: { id: schoolScope(actor), archivedAt: null },
      orderBy: { name: "asc" },
    }),
    plans: await tx.feePlan.findMany({
      where: { schoolId: schoolScope(actor) },
      include: { school: true },
      orderBy: { name: "asc" },
    }),
  }));
}

export async function createFeePlan(actor: Actor, input: unknown) {
  authorize(actor, "finance.manage");
  const data = feePlanSchema.parse(input);
  authorizeSchool(actor, "finance.manage", data.schoolId);
  return withTenant(actor.tenantId, async (tx) => {
    await requireActiveSchool(tx, data.schoolId);
    const plan = await tx.feePlan.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "fee_plan.created", "FeePlan", plan.id);
    return plan;
  });
}

async function requireStudent(tx: TenantTransaction, actor: Actor, studentId: string) {
  const student = await tx.student.findUnique({ where: { id: studentId } });
  if (!student) throw notFound();
  authorizeSchool(actor, "finance.manage", student.schoolId);
  return student;
}

export async function getStudentFinance(actor: Actor, studentId: string) {
  authorize(actor, "finance.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    const plans = await tx.feePlan.findMany({
      where: { schoolId: student.schoolId },
      orderBy: { name: "asc" },
    });
    const invoices = await tx.invoice.findMany({
      where: { contract: { studentId } },
      include: withPlan,
      orderBy: { dueDate: "asc" },
    });
    const contracts = await tx.contract.findMany({
      where: { studentId },
      include: { plan: true },
      orderBy: { year: "desc" },
    });
    const now = day(today());
    return {
      plans,
      contracts,
      invoices: invoices.map((invoice) => ({
        id: invoice.id,
        dueDate: invoice.dueDate,
        status: invoice.status,
        amount: invoice.amount.toFixed(2),
        dueToday: invoice.status === "OPEN" ? due(invoice, now).toFixed(2) : null,
      })),
    };
  });
}

/* Um contrato ativo por aluno e ano. Bolsa integral não gera mensalidades. */
export async function createContract(actor: Actor, studentId: string, input: unknown) {
  authorize(actor, "finance.manage");
  const data = contractSchema.parse(input);
  const created = await withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    if (student.archivedAt) throw new DomainError("archived", "O aluno está inativo.");
    const plan = await tx.feePlan.findUnique({ where: { id: data.planId } });
    if (!plan || plan.schoolId !== student.schoolId) {
      throw new DomainError("invalid_plan", "Escolha um plano da escola do aluno.");
    }
    if (data.firstMonth + plan.installments - 1 > 12) {
      throw new DomainError("invalid_month", "As mensalidades passam de dezembro.");
    }
    /* Trava o aluno para dois cliques não criarem dois contratos. */
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${studentId}))`;
    const active = await tx.contract.findFirst({
      where: { studentId, year: data.year, cancelledAt: null },
    });
    if (active) {
      throw new DomainError("duplicate", `O aluno já tem contrato ativo em ${data.year}.`);
    }
    const contract = await tx.contract.create({
      data: {
        tenantId: actor.tenantId,
        studentId,
        planId: plan.id,
        year: data.year,
        discountPercent: data.discountPercent,
        discountReason: data.discountReason,
      },
    });
    const amount = discounted(plan.amount, contract.discountPercent);
    if (amount.greaterThan(0)) {
      await tx.invoice.createMany({
        data: Array.from({ length: plan.installments }, (_, index) => ({
          tenantId: actor.tenantId,
          contractId: contract.id,
          number: index + 1,
          dueDate: new Date(Date.UTC(data.year, data.firstMonth - 1 + index, plan.dueDay)),
          amount,
        })),
      });
    }
    await recordAction(tx, actor, "contract.created", "Contract", contract.id);
    return tx.invoice.findMany({ where: { contractId: contract.id }, select: { id: true } });
  });
  /* A cobrança é criada fora da transação: um provedor real é uma chamada de rede. */
  for (const { id } of created) {
    const { chargeId } = await paymentProvider.createCharge(id);
    await withTenant(actor.tenantId, (tx) =>
      tx.invoice.update({ where: { id }, data: { chargeId } }),
    );
  }
}

/* Cancela o que ainda não venceu; o que está atrasado continua sendo devido. */
export async function cancelContract(actor: Actor, contractId: string) {
  authorize(actor, "finance.manage");
  await withTenant(actor.tenantId, async (tx) => {
    const contract = await tx.contract.findUnique({ where: { id: contractId } });
    if (!contract || contract.cancelledAt) throw notFound();
    await requireStudent(tx, actor, contract.studentId);
    await tx.contract.update({ where: { id: contractId }, data: { cancelledAt: new Date() } });
    await tx.invoice.updateMany({
      where: { contractId, status: "OPEN", dueDate: { gte: day(today()) } },
      data: { status: "CANCELLED" },
    });
    await recordAction(tx, actor, "contract.cancelled", "Contract", contractId);
  });
}

/* Família: só o responsável vê valores, nunca o próprio aluno. */
export async function listFamilyInvoices(actor: Actor, studentId: string) {
  authorize(actor, "family.portal");
  const email = await getUserEmail(actor.userId);
  if (!email) throw notFound();
  return withTenant(actor.tenantId, async (tx) => {
    const link = await tx.studentGuardian.findFirst({
      where: { studentId, guardian: { email: { equals: email, mode: "insensitive" } } },
    });
    if (!link) return [];
    const invoices = await tx.invoice.findMany({
      where: { contract: { studentId }, status: { not: "CANCELLED" } },
      include: withPlan,
      orderBy: { dueDate: "asc" },
    });
    const now = day(today());
    return invoices.map((invoice) => ({
      id: invoice.id,
      dueDate: invoice.dueDate,
      paid: invoice.status === "PAID",
      amount: (invoice.status === "PAID" ? invoice.paidAmount! : due(invoice, now)).toFixed(2),
      charge:
        invoice.status === "OPEN" && invoice.chargeId ? simulatedCharge(invoice.chargeId) : null,
    }));
  });
}

/* ---------- Baixa de pagamento ---------- */

function claimedTenant(body: string) {
  try {
    return z.object({ tenantId: z.uuid() }).parse(JSON.parse(body)).tenantId;
  } catch {
    return null;
  }
}

/*
 * O corpo vem assinado pelo provedor. O mesmo evento repetido não faz nada.
 * Pagamento a menor ou de mensalidade cancelada fica registrado sem dar baixa.
 */
export async function handlePaymentWebhook(body: string, signature: string) {
  /* A rede indicada no corpo só escolhe o segredo; nada é feito antes da assinatura. */
  const tenantId = claimedTenant(body);
  const secret = tenantId ? await getWebhookSecret(tenantId) : null;
  if (!secret || !hasValidSignature(body, signature, secret)) {
    throw new DomainError("forbidden", "Assinatura inválida.");
  }
  const event = paymentSchema.parse(JSON.parse(body));
  return withTenant(event.tenantId, async (tx) => {
    const inserted = await tx.paymentEvent.createMany({
      data: [{ tenantId: event.tenantId, eventId: event.eventId }],
      skipDuplicates: true,
    });
    if (inserted.count === 0) return "duplicate" as const;
    const invoice = await tx.invoice.findFirst({
      where: { chargeId: event.chargeId },
      include: withPlan,
    });
    /* Sem a mensalidade, desfaz o registro do evento para o provedor tentar de novo. */
    if (!invoice) throw notFound();
    if (invoice.status === "PAID") return "already_paid" as const;
    const paidAt = new Date(event.paidAt);
    const amount = new Decimal(event.amount);
    const settled =
      invoice.status === "OPEN" && amount.greaterThanOrEqualTo(due(invoice, day(today(paidAt))));
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAt, paidAmount: amount, ...(settled ? { status: "PAID" as const } : {}) },
    });
    return settled ? ("paid" as const) : ("divergent" as const);
  });
}

/* ---------- Inadimplência e conciliação ---------- */

export async function listOverdue(actor: Actor, on = today()) {
  authorize(actor, "finance.manage");
  const now = day(on);
  return withTenant(actor.tenantId, async (tx) => {
    const invoices = await tx.invoice.findMany({
      where: {
        status: "OPEN",
        dueDate: { lt: now },
        contract: { student: { schoolId: schoolScope(actor) } },
      },
      include: withPlan,
    });
    const students = new Map<string, { name: string; count: number; total: Prisma.Decimal }>();
    for (const invoice of invoices) {
      if (effectiveDue(invoice.dueDate) >= now) continue;
      const { id, name } = invoice.contract.student;
      const item = students.get(id) ?? { name, count: 0, total: new Decimal(0) };
      item.count += 1;
      item.total = item.total.plus(due(invoice, now));
      students.set(id, item);
    }
    return [...students]
      .map(([id, item]) => ({ id, ...item, total: item.total.toFixed(2) }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  });
}

export async function getReconciliation(actor: Actor, month: unknown) {
  authorize(actor, "finance.manage");
  const value = monthSchema.parse(month);
  const [year = 0, number = 0] = value.split("-").map(Number);
  /* Meia-noite de São Paulo, para o mês bater com o extrato. */
  const start = new Date(Date.UTC(year, number - 1, 1, 3));
  const end = new Date(Date.UTC(year, number, 1, 3));
  const scope = { contract: { student: { schoolId: schoolScope(actor) } } };
  return withTenant(actor.tenantId, async (tx) => {
    const billed = await tx.invoice.findMany({
      where: {
        ...scope,
        status: { not: "CANCELLED" },
        dueDate: {
          gte: new Date(Date.UTC(year, number - 1, 1)),
          lt: new Date(Date.UTC(year, number, 1)),
        },
      },
    });
    const received = await tx.invoice.findMany({
      where: { ...scope, paidAt: { gte: start, lt: end } },
      include: withPlan,
      orderBy: { paidAt: "asc" },
    });
    const sum = (values: Prisma.Decimal[]) =>
      values.reduce((total, item) => total.plus(item), new Decimal(0)).toFixed(2);
    await recordAction(tx, actor, "finance.reconciliation_read", "Tenant", actor.tenantId);
    return {
      month: value,
      billed: sum(billed.map((item) => item.amount)),
      received: sum(received.map((item) => item.paidAmount!)),
      payments: received.map((item) => ({
        id: item.id,
        student: item.contract.student.name,
        chargeId: item.chargeId ?? "",
        paidOn: today(item.paidAt!),
        amount: item.paidAmount!.toFixed(2),
        divergent: item.status !== "PAID",
      })),
    };
  });
}
