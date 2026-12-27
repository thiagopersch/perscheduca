import "server-only";
import { randomUUID } from "node:crypto";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { readRows, studentKeys, validateRows, type LineError, type ParsedRow } from "./import";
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

export type ImportFile = { name: string; content: Buffer };

async function checkImport(
  tx: TenantTransaction,
  schoolId: string,
  rows: ParsedRow[],
): Promise<LineError[]> {
  /* CPF e código são únicos na rede; nome e nascimento, comparados na escola. */
  const cpfs = rows.flatMap((row) => row.student.cpf ?? []);
  const codes = rows.flatMap((row) => row.student.code ?? []);
  const existing = await tx.student.findMany({
    where: { OR: [{ schoolId }, { cpf: { in: cpfs } }, { code: { in: codes } }] },
    select: { name: true, birthDate: true, cpf: true, code: true },
  });
  const taken = new Set(existing.flatMap((item) => studentKeys(item).map((key) => key.value)));
  return rows.flatMap((row) =>
    studentKeys(row.student)
      .filter((key) => taken.has(key.value))
      .map((key) => ({ line: row.line, message: `${key.label}: já existe um aluno cadastrado.` })),
  );
}

async function insertRows(
  tx: TenantTransaction,
  tenantId: string,
  schoolId: string,
  rows: ParsedRow[],
) {
  const cpfs = rows.flatMap((row) => row.guardian?.cpf ?? []);
  const known = await tx.guardian.findMany({
    where: { cpf: { in: cpfs } },
    select: { id: true, cpf: true },
  });
  const guardianByCpf = new Map(known.map((guardian) => [guardian.cpf, guardian.id]));

  const students = [];
  const guardians = [];
  const links = [];
  for (const row of rows) {
    const studentId = randomUUID();
    students.push({ ...row.student, id: studentId, tenantId, schoolId });
    if (!row.guardian) continue;
    const { relationship, ...data } = row.guardian;
    let guardianId = data.cpf ? guardianByCpf.get(data.cpf) : undefined;
    if (!guardianId) {
      guardianId = randomUUID();
      guardians.push({ ...data, id: guardianId, tenantId });
      if (data.cpf) guardianByCpf.set(data.cpf, guardianId);
    }
    links.push({ tenantId, studentId, guardianId, relationship });
  }
  await tx.student.createMany({ data: students });
  await tx.guardian.createMany({ data: guardians });
  await tx.studentGuardian.createMany({ data: links });
}

/*
 * Sem `confirm`, só confere e devolve a pré-visualização. Com `confirm`, grava
 * tudo em uma transação, e somente se nenhuma linha tiver erro.
 */
export async function importStudents(
  actor: Actor,
  schoolId: string,
  file: ImportFile,
  { confirm }: { confirm: boolean },
) {
  authorizeSchool(actor, "enrollment.manage", schoolId);
  const rows = await readRows(file.content, file.name);
  const { parsed, errors } = validateRows(rows, schoolId);

  return withTenant(
    actor.tenantId,
    async (tx) => {
      if (!(await tx.school.findUnique({ where: { id: schoolId } }))) {
        throw new DomainError("not_found", "Escola não encontrada.");
      }
      const allErrors = [...errors, ...(await checkImport(tx, schoolId, parsed))].sort(
        (a, b) => a.line - b.line,
      );
      const imported = confirm && allErrors.length === 0;
      if (imported) {
        await insertRows(tx, actor.tenantId, schoolId, parsed);
        await recordAction(tx, actor, "students.imported", "School", schoolId, {
          count: parsed.length,
        });
      }
      return {
        imported,
        total: rows.length,
        errorCount: allErrors.length,
        errors: allErrors.slice(0, 100),
        sample: parsed.slice(0, 10).map((row) => ({
          line: row.line,
          name: row.student.name,
          guardian: row.guardian?.name ?? "",
        })),
      };
    },
    { timeout: 60_000 },
  );
}
