import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { guardianSchema, studentSchema } from "./schemas";

export const PAGE_SIZE = 25;

const notFound = () => new DomainError("not_found", "Aluno não encontrado.");

export async function listStudents(
  actor: Actor,
  filter: { query?: string; schoolId?: string; page?: number } = {},
) {
  authorize(actor, "enrollment.manage");
  if (filter.schoolId) authorizeSchool(actor, "enrollment.manage", filter.schoolId);
  const query = filter.query?.trim();
  const where = {
    schoolId: filter.schoolId ?? schoolScope(actor),
    ...(query ? { name: { contains: query, mode: "insensitive" as const } } : {}),
  };
  const page = Math.max(1, Math.trunc(filter.page ?? 1) || 1);

  return withTenant(actor.tenantId, async (tx) => ({
    page,
    total: await tx.student.count({ where }),
    students: await tx.student.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, birthDate: true, school: { select: { name: true } } },
    }),
  }));
}

/* Carrega o aluno e confere o acesso à escola dele. */
async function requireStudent(tx: TenantTransaction, actor: Actor, studentId: string) {
  const student = await tx.student.findFirst({
    where: { id: studentId, schoolId: schoolScope(actor) },
    include: { guardians: { include: { guardian: true }, orderBy: { guardian: { name: "asc" } } } },
  });
  if (!student) throw notFound();
  return student;
}

export async function getStudent(actor: Actor, studentId: string) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, (tx) => requireStudent(tx, actor, studentId));
}

export async function createStudent(actor: Actor, input: unknown) {
  authorize(actor, "enrollment.manage");
  const data = studentSchema.parse(input);
  authorizeSchool(actor, "enrollment.manage", data.schoolId);
  return withTenant(actor.tenantId, async (tx) => {
    const student = await tx.student.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "student.created", "Student", student.id);
    return student;
  });
}

export async function updateStudent(actor: Actor, studentId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const data = studentSchema.parse(input);
  authorizeSchool(actor, "enrollment.manage", data.schoolId);
  await withTenant(actor.tenantId, async (tx) => {
    await requireStudent(tx, actor, studentId);
    await tx.student.update({ where: { id: studentId }, data });
    await recordAction(tx, actor, "student.updated", "Student", studentId);
  });
}

/* Um responsável com CPF já cadastrado é reaproveitado (irmãos, por exemplo). */
export async function addGuardian(actor: Actor, studentId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { relationship, ...data } = guardianSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireStudent(tx, actor, studentId);
    const existing = data.cpf ? await tx.guardian.findFirst({ where: { cpf: data.cpf } }) : null;
    const guardian =
      existing ?? (await tx.guardian.create({ data: { ...data, tenantId: actor.tenantId } }));
    await tx.studentGuardian.create({
      data: { tenantId: actor.tenantId, studentId, guardianId: guardian.id, relationship },
    });
    await recordAction(tx, actor, "guardian.linked", "Student", studentId, {
      guardianId: guardian.id,
    });
  });
}

export async function removeGuardian(actor: Actor, studentId: string, guardianId: string) {
  authorize(actor, "enrollment.manage");
  await withTenant(actor.tenantId, async (tx) => {
    await requireStudent(tx, actor, studentId);
    await tx.studentGuardian.deleteMany({ where: { studentId, guardianId } });
    await recordAction(tx, actor, "guardian.unlinked", "Student", studentId, { guardianId });
  });
}
