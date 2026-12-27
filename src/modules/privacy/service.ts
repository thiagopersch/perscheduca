/* LGPD: consentimento, exportação e anonimização dos dados de um aluno. */
import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { deleteOrphanGuardians } from "@/modules/enrollment/service";
import { consentSchema } from "./schemas";

export const ANONYMIZED_NAME = "Aluno anonimizado";

/* Só alunos das escolas de quem está usando o sistema. */
async function requireStudent(tx: TenantTransaction, actor: Actor, studentId: string) {
  const student = await tx.student.findFirst({
    where: { id: studentId, schoolId: schoolScope(actor) },
    include: { guardians: true },
  });
  if (!student) throw new DomainError("not_found", "Aluno não encontrado.");
  return student;
}

/* O registro mais recente de cada responsável e finalidade é o que vale. */
export async function listConsents(actor: Actor, studentId: string) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    await requireStudent(tx, actor, studentId);
    const records = await tx.consent.findMany({
      where: { studentId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const guardians = await tx.guardian.findMany({
      where: { id: { in: records.map((record) => record.guardianId) } },
      select: { id: true, name: true },
    });
    const names = new Map(guardians.map((guardian) => [guardian.id, guardian.name]));
    const seen = new Set<string>();
    return records
      .filter((record) => {
        const key = `${record.guardianId}:${record.purpose}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((record) => ({ ...record, guardianName: names.get(record.guardianId) ?? "Removido" }));
  });
}

export async function recordConsent(actor: Actor, studentId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const data = consentSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    if (!student.guardians.some((link) => link.guardianId === data.guardianId)) {
      throw new DomainError("not_found", "Essa pessoa não é responsável pelo aluno.");
    }
    const consent = await tx.consent.create({
      data: { ...data, studentId, tenantId: actor.tenantId, recordedById: actor.userId },
    });
    await recordAction(tx, actor, "consent.recorded", "Consent", consent.id, {
      purpose: data.purpose,
      granted: data.granted,
    });
  });
}

/* Tudo o que o sistema guarda sobre o aluno, para entregar ao titular. */
export async function exportStudentData(actor: Actor, studentId: string) {
  authorize(actor, "lgpd.export");
  return withTenant(actor.tenantId, async (tx) => {
    await requireStudent(tx, actor, studentId);
    const data = await tx.student.findUniqueOrThrow({
      where: { id: studentId },
      omit: { tenantId: true },
      include: {
        school: { select: { name: true } },
        guardians: {
          select: {
            relationship: true,
            guardian: { select: { name: true, cpf: true, phone: true, email: true } },
          },
        },
        enrollments: {
          select: {
            year: true,
            status: true,
            startedOn: true,
            endedOn: true,
            classGroup: { select: { name: true } },
            history: {
              select: { event: true, className: true, effectiveOn: true, reason: true },
            },
            attendance: {
              select: { present: true, lesson: { select: { date: true, periods: true } } },
            },
            scores: {
              select: {
                value: true,
                assessment: { select: { name: true, date: true } },
              },
            },
            termResults: {
              select: {
                average: true,
                term: { select: { number: true } },
                subject: { select: { name: true } },
              },
            },
            recoveries: { select: { value: true, subject: { select: { name: true } } } },
            examScores: { select: { value: true, subject: { select: { name: true } } } },
          },
        },
        occurrences: {
          select: { date: true, kind: true, description: true, sharedWithFamily: true },
        },
        consents: { select: { purpose: true, granted: true, createdAt: true } },
        reenrollments: { select: { year: true, status: true, createdAt: true } },
        contracts: {
          select: {
            year: true,
            discountPercent: true,
            discountReason: true,
            cancelledAt: true,
            invoices: {
              select: {
                number: true,
                dueDate: true,
                amount: true,
                status: true,
                paidAt: true,
                paidAmount: true,
              },
            },
          },
        },
      },
    });
    await recordAction(tx, actor, "student.data_exported", "Student", studentId);
    return data;
  });
}

/*
 * Quem nunca teve matrícula nem contrato é anonimizado por inteiro. Com histórico,
 * só o contato sai: nome, nascimento e notas continuam.
 */
export async function anonymizeStudent(actor: Actor, studentId: string) {
  authorize(actor, "lgpd.anonymize");
  return withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    await tx.$queryRaw`select id from students where id = ${studentId}::uuid for update`;
    if (await tx.enrollment.count({ where: { studentId, status: "ACTIVE" } })) {
      throw new DomainError("has_enrollment", "Encerre a matrícula antes de anonimizar.");
    }
    /* Contratos são registro financeiro e precisam continuar identificáveis. */
    const history =
      (await tx.enrollment.count({ where: { studentId } })) +
      (await tx.contract.count({ where: { studentId } }));
    const full = history === 0;

    /* Sai só o responsável que não cuida de outro aluno; na anonimização total, todos. */
    const guardianIds = student.guardians.map((link) => link.guardianId);
    const shared = full
      ? []
      : await tx.studentGuardian.findMany({
          where: { guardianId: { in: guardianIds }, studentId: { not: studentId } },
          select: { guardianId: true },
        });
    const keep = new Set(shared.map((link) => link.guardianId));
    const unlink = guardianIds.filter((id) => !keep.has(id));
    await tx.studentGuardian.deleteMany({ where: { studentId, guardianId: { in: unlink } } });
    await deleteOrphanGuardians(tx, unlink);

    if (full) {
      await tx.occurrence.deleteMany({ where: { studentId } });
      await tx.reenrollmentRequest.deleteMany({ where: { studentId } });
    }
    const now = new Date();
    await tx.student.update({
      where: { id: studentId },
      data: full
        ? {
            name: ANONYMIZED_NAME,
            birthDate: new Date(Date.UTC(1900, 0, 1)),
            cpf: null,
            code: null,
            nis: null,
            email: null,
            archivedAt: now,
            anonymizedAt: now,
          }
        : { email: null },
    });
    await recordAction(tx, actor, "student.anonymized", "Student", studentId, { full });
    return full ? ("full" as const) : ("contacts" as const);
  });
}
