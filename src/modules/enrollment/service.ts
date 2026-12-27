import "server-only";
import { randomUUID } from "node:crypto";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireActiveSchool } from "@/modules/school/service";
import { lockClassGroup, requireClassGroup } from "@/modules/academic/service";
import { readRows, studentKeys, validateRows, type LineError, type ParsedRow } from "./import";
import {
  classChangeSchema,
  enrollSchema,
  exitSchema,
  guardianSchema,
  lookupSchema,
  studentSchema,
} from "./schemas";

export const PAGE_SIZE = 25;

const notFound = () => new DomainError("not_found", "Aluno não encontrado.");

export async function listStudents(
  actor: Actor,
  filter: { query?: string; schoolId?: string; page?: number; archived?: boolean } = {},
) {
  authorize(actor, "enrollment.manage");
  if (filter.schoolId) authorizeSchool(actor, "enrollment.manage", filter.schoolId);
  const query = filter.query?.trim();
  const digits = query?.replace(/[.\-\s]/g, "") ?? "";
  const where = {
    archivedAt: filter.archived ? { not: null } : null,
    schoolId: filter.schoolId ?? schoolScope(actor),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { code: { equals: query, mode: "insensitive" as const } },
            ...(/^\d{11}$/.test(digits) ? [{ cpf: digits }] : []),
          ],
        }
      : {}),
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
      select: {
        id: true,
        name: true,
        birthDate: true,
        school: { select: { name: true } },
        enrollments: {
          where: { status: "ACTIVE" },
          orderBy: { year: "desc" },
          take: 1,
          select: { year: true, classGroup: { select: { name: true } } },
        },
      },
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
    await requireActiveSchool(tx, data.schoolId);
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
    const student = await requireStudent(tx, actor, studentId);
    if (student.anonymizedAt) {
      throw new DomainError("anonymized", "Um cadastro anonimizado não pode ser alterado.");
    }
    if (student.schoolId !== data.schoolId) await requireActiveSchool(tx, data.schoolId);
    if (
      student.schoolId !== data.schoolId &&
      (await tx.enrollment.count({ where: { studentId, status: "ACTIVE" } }))
    ) {
      throw new DomainError(
        "has_enrollment",
        "O aluno tem matrícula ativa. Registre a transferência antes de mudar de escola.",
      );
    }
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

/* Sem histórico, exclui o aluno e os responsáveis que só eram dele; com histórico, inativa. */
export async function removeStudent(actor: Actor, studentId: string) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    await tx.$queryRaw`select id from students where id = ${studentId}::uuid for update`;
    const where = { studentId };
    if (await tx.enrollment.count({ where: { studentId, status: "ACTIVE" } })) {
      throw new DomainError("has_enrollment", "Encerre a matrícula antes de remover o aluno.");
    }
    let used = await tx.enrollment.count({ where });
    used += await tx.occurrence.count({ where });
    used += await tx.contract.count({ where });
    used += await tx.reenrollmentRequest.count({ where });
    used += await tx.consent.count({ where });
    const outcome = used ? ("archived" as const) : ("deleted" as const);
    if (used) {
      await tx.student.update({ where: { id: studentId }, data: { archivedAt: new Date() } });
    } else {
      await tx.student.delete({ where: { id: studentId } });
      await deleteOrphanGuardians(
        tx,
        student.guardians.map((link) => link.guardianId),
      );
    }
    await recordAction(tx, actor, `student.${outcome}`, "Student", studentId);
    return outcome;
  });
}

export async function restoreStudent(actor: Actor, studentId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    const student = await requireStudent(tx, actor, studentId);
    if (student.anonymizedAt) {
      throw new DomainError("anonymized", "Um cadastro anonimizado não pode ser reativado.");
    }
    await tx.student.update({ where: { id: studentId }, data: { archivedAt: null } });
    await recordAction(tx, actor, "student.restored", "Student", studentId);
  });
}

/* Responsável que não tem mais nenhum aluno é apagado. */
export async function deleteOrphanGuardians(tx: TenantTransaction, guardianIds: string[]) {
  await tx.guardian.deleteMany({ where: { id: { in: guardianIds }, students: { none: {} } } });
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
      await requireActiveSchool(tx, schoolId);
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

/*
 * Saiu por transferência e ainda não foi recebido: é o último evento do
 * histórico. As datas das matrículas podem empatar, o registro não.
 */
async function wasReleased(tx: TenantTransaction, studentId: string) {
  const last = await tx.enrollmentHistory.findFirst({
    where: { enrollment: { studentId } },
    orderBy: { createdAt: "desc" },
  });
  return last?.event === "TRANSFERRED";
}

/*
 * Ficha do aluno com o histórico. Quem já teve o aluno e não o tem mais vê
 * apenas nome, nascimento e o que aconteceu nas suas escolas.
 */
export async function getStudentRecord(actor: Actor, studentId: string) {
  authorize(actor, "enrollment.manage");
  const scope = schoolScope(actor);
  return withTenant(actor.tenantId, async (tx) => {
    const found = await tx.student.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, birthDate: true, schoolId: true },
    });
    if (!found) throw notFound();
    const current = !scope || scope.in.includes(found.schoolId);
    const enrollments = await tx.enrollment.findMany({
      where: {
        studentId,
        ...(current ? {} : { classGroup: { academicYear: { schoolId: scope } } }),
      },
      include: {
        classGroup: { include: { academicYear: { include: { school: true } } } },
        history: { orderBy: { createdAt: "asc" } },
      },
      orderBy: [{ year: "desc" }, { startedOn: "desc" }],
    });
    if (!current && enrollments.length === 0) throw notFound();
    return {
      ...found,
      student: current ? await requireStudent(tx, actor, studentId) : null,
      enrollments,
    };
  });
}

/* Alunos da escola da turma que não têm matrícula ativa no ano dela. */
export async function listCandidates(
  actor: Actor,
  classGroupId: string,
  filter: { previousClassId?: string } = {},
) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
    const { schoolId, year } = group.academicYear;
    const previousClasses = await tx.classGroup.findMany({
      where: { academicYear: { schoolId, year: year - 1 } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const students = await tx.student.findMany({
      where: {
        schoolId,
        archivedAt: null,
        enrollments: { none: { year, status: "ACTIVE" } },
        ...(filter.previousClassId
          ? {
              AND: {
                enrollments: {
                  some: { classGroupId: filter.previousClassId, status: "ACTIVE" },
                },
              },
            }
          : {}),
      },
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 200,
    });
    return { students, previousClasses };
  });
}

function checkDate(date: Date, year: number) {
  const dateYear = date.getUTCFullYear();
  /* A matrícula costuma ser feita no fim do ano anterior. */
  if (dateYear !== year && dateYear !== year - 1) {
    throw new DomainError("invalid_date", `Use uma data de ${year - 1} ou ${year}.`);
  }
}

async function requireVacancies(
  tx: TenantTransaction,
  group: { id: string; capacity: number },
  needed: number,
) {
  await lockClassGroup(tx, group.id);
  /* A capacidade é relida depois da trava. */
  const { capacity } = await tx.classGroup.findUniqueOrThrow({ where: { id: group.id } });
  const occupied = await tx.enrollment.count({
    where: { classGroupId: group.id, status: "ACTIVE" },
  });
  const free = capacity - occupied;
  if (needed > free) {
    throw new DomainError("class_full", `A turma tem ${free} vaga(s) livre(s).`);
  }
}

/* Matricula um ou vários alunos: ou todos entram, ou nenhum. */
export async function enrollStudents(actor: Actor, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { classGroupId, studentIds, effectiveOn } = enrollSchema.parse(input);
  const ids = [...new Set(studentIds)];

  return withTenant(
    actor.tenantId,
    async (tx) => {
      const group = await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
      const { schoolId, year } = group.academicYear;
      if (group.archivedAt) throw new DomainError("archived", "A turma está inativa.");
      checkDate(effectiveOn, year);
      await requireVacancies(tx, group, ids.length);

      const students = await tx.student.findMany({
        where: { id: { in: ids } },
        include: { enrollments: true },
      });
      if (students.length !== ids.length) throw notFound();

      for (const student of students) {
        if (student.archivedAt) {
          throw new DomainError("archived", "Há aluno inativo. Reative antes de matricular.");
        }
        if (student.enrollments.some((item) => item.year === year && item.status === "ACTIVE")) {
          throw new DomainError("duplicate", `Há aluno que já tem matrícula ativa em ${year}.`);
        }
        if (student.schoolId !== schoolId) {
          /* Só recebe de outra escola quem foi liberado por transferência. */
          if (!(await wasReleased(tx, student.id))) throw notFound();
          await tx.student.update({ where: { id: student.id }, data: { schoolId } });
        }
        const enrollment = await tx.enrollment.create({
          data: {
            tenantId: actor.tenantId,
            studentId: student.id,
            classGroupId,
            year,
            startedOn: effectiveOn,
          },
        });
        await addHistory(tx, actor, enrollment.id, "ENROLLED", group.name, effectiveOn);
        await recordAction(tx, actor, "enrollment.created", "Enrollment", enrollment.id);
      }
      return ids.length;
    },
    { timeout: 60_000 },
  );
}

async function addHistory(
  tx: TenantTransaction,
  actor: Actor,
  enrollmentId: string,
  event: "ENROLLED" | "CLASS_CHANGED" | "TRANSFERRED" | "CANCELLED",
  className: string,
  effectiveOn: Date,
  reason: string | null = null,
) {
  await tx.enrollmentHistory.create({
    data: {
      tenantId: actor.tenantId,
      enrollmentId,
      event,
      className,
      effectiveOn,
      reason,
      actorUserId: actor.userId,
    },
  });
}

async function requireActiveEnrollment(
  tx: TenantTransaction,
  actor: Actor,
  enrollmentId: string,
  effectiveOn: Date,
) {
  const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
  if (!enrollment) throw new DomainError("not_found", "Matrícula não encontrada.");
  const group = await requireClassGroup(tx, actor, "enrollment.manage", enrollment.classGroupId);
  if (enrollment.status !== "ACTIVE") {
    throw new DomainError("not_active", "Esta matrícula já foi encerrada.");
  }
  checkDate(effectiveOn, enrollment.year);
  if (effectiveOn < enrollment.startedOn) {
    throw new DomainError("invalid_date", "A data é anterior à matrícula.");
  }
  return { enrollment, group };
}

export async function changeClass(actor: Actor, enrollmentId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { classGroupId, effectiveOn, reason } = classChangeSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const { group } = await requireActiveEnrollment(tx, actor, enrollmentId, effectiveOn);
    const target = await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
    if (
      target.id === group.id ||
      target.archivedAt ||
      target.academicYearId !== group.academicYearId
    ) {
      throw new DomainError("invalid_class", "Escolha outra turma da mesma escola e ano.");
    }
    await requireVacancies(tx, target, 1);
    await tx.enrollment.update({ where: { id: enrollmentId }, data: { classGroupId } });
    await addHistory(tx, actor, enrollmentId, "CLASS_CHANGED", target.name, effectiveOn, reason);
    await recordAction(tx, actor, "enrollment.class_changed", "Enrollment", enrollmentId);
  });
}

/* Transferência (saída) ou cancelamento. O histórico continua. */
export async function closeEnrollment(actor: Actor, enrollmentId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { kind, effectiveOn, reason } = exitSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const { group } = await requireActiveEnrollment(tx, actor, enrollmentId, effectiveOn);
    const { count } = await tx.enrollment.updateMany({
      where: { id: enrollmentId, status: "ACTIVE" },
      data: { status: kind, endedOn: effectiveOn },
    });
    if (count === 0) throw new DomainError("not_active", "Esta matrícula já foi encerrada.");
    await addHistory(tx, actor, enrollmentId, kind, group.name, effectiveOn, reason);
    await recordAction(tx, actor, `enrollment.${kind.toLowerCase()}`, "Enrollment", enrollmentId);
  });
}

/*
 * Acha, pelo CPF ou código exato, um aluno liberado por transferência em outra
 * escola. Devolve só nome e nascimento, e a consulta fica na auditoria.
 */
export async function findTransferredStudent(actor: Actor, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { document } = lookupSchema.parse(input);
  const digits = document.replace(/\D/g, "");
  return withTenant(actor.tenantId, async (tx) => {
    const student = await tx.student.findFirst({
      where: { OR: [{ code: document }, ...(digits.length === 11 ? [{ cpf: digits }] : [])] },
      select: { id: true, name: true, birthDate: true },
    });
    if (!student || !(await wasReleased(tx, student.id))) return null;
    await recordAction(tx, actor, "student.looked_up", "Student", student.id);
    return student;
  });
}

/*
 * Quem está na turma numa data: entrou até ela (matrícula ou troca de turma) e
 * ainda não tinha saído. Transferido sai da chamada a partir da data.
 */
export async function listRoll(tx: TenantTransaction, classGroupId: string, date: Date) {
  const enrollments = await tx.enrollment.findMany({
    where: {
      classGroupId,
      startedOn: { lte: date },
      OR: [{ status: "ACTIVE" }, { endedOn: { gt: date } }],
    },
    include: rosterInclude,
    orderBy: { student: { name: "asc" } },
  });
  return enrollments.map(toRosterEntry).filter((entry) => entry.joinedOn <= date);
}

/* Alunos com matrícula ativa na turma, com a data em que entraram nela. */
export async function listActiveRoster(tx: TenantTransaction, classGroupId: string) {
  const enrollments = await tx.enrollment.findMany({
    where: { classGroupId, status: "ACTIVE" },
    include: rosterInclude,
    orderBy: { student: { name: "asc" } },
  });
  return enrollments.map(toRosterEntry);
}

const rosterInclude = {
  student: { select: { id: true, name: true } },
  history: {
    where: { event: { in: ["ENROLLED" as const, "CLASS_CHANGED" as const] } },
    orderBy: { createdAt: "desc" as const },
    take: 1,
  },
};

function toRosterEntry(enrollment: {
  id: string;
  startedOn: Date;
  student: { id: string; name: string };
  history: { effectiveOn: Date }[];
}) {
  return {
    enrollmentId: enrollment.id,
    studentId: enrollment.student.id,
    name: enrollment.student.name,
    joinedOn: enrollment.history[0]?.effectiveOn ?? enrollment.startedOn,
  };
}
