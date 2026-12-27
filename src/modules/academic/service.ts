import "server-only";
import { randomUUID } from "node:crypto";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import type { Permission } from "@/modules/identity/permissions";
import { getUserEmail } from "@/modules/identity/service";
import { requireAcademicYear, requireActiveSchool } from "@/modules/school/service";
import {
  assignmentSchema,
  attendanceModeSchema,
  classGroupSchema,
  classGroupUpdateSchema,
  courseSchema,
  curriculumSchema,
  gradeLevelSchema,
  subjectSchema,
  teacherSchema,
} from "./schemas";
import { findRoomProblems } from "./rooms";
import { readTeacherRows, validateTeacherRows } from "./teacher-import";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

/* Cursos, séries e disciplinas valem para a rede toda. */
export async function getCatalog(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => ({
    courses: await tx.course.findMany({
      orderBy: { name: "asc" },
      where: { archivedAt: null },
      include: {
        gradeLevels: {
          where: { archivedAt: null },
          orderBy: [{ position: "asc" }, { name: "asc" }],
        },
      },
    }),
    subjects: await tx.subject.findMany({
      where: { archivedAt: null },
      orderBy: { name: "asc" },
    }),
  }));
}

export async function getArchivedCatalog(actor: Actor) {
  authorize(actor, "school.configure");
  const args = { where: { archivedAt: { not: null } }, orderBy: { name: "asc" as const } };
  return withTenant(actor.tenantId, async (tx) => ({
    courses: await tx.course.findMany(args),
    gradeLevels: await tx.gradeLevel.findMany({ ...args, include: { course: true } }),
    subjects: await tx.subject.findMany(args),
  }));
}

export async function createCourse(actor: Actor, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = courseSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const course = await tx.course.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "course.created", "Course", course.id);
  });
}

export async function createGradeLevel(actor: Actor, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = gradeLevelSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    if (!(await tx.course.count({ where: { id: data.courseId, archivedAt: null } }))) {
      throw new DomainError("archived", "O curso está inativo ou não foi encontrado.");
    }
    const grade = await tx.gradeLevel.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "grade_level.created", "GradeLevel", grade.id);
  });
}

export async function createSubject(actor: Actor, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = subjectSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const subject = await tx.subject.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "subject.created", "Subject", subject.id);
  });
}

export async function listCurriculum(actor: Actor, yearId: string) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    await requireAcademicYear(tx, actor, "school.configure", yearId);
    return tx.curriculum.findMany({
      where: { academicYearId: yearId },
      include: { gradeLevel: true, subject: true },
      orderBy: [{ gradeLevel: { position: "asc" } }, { subject: { name: "asc" } }],
    });
  });
}

/* Incluir de novo a mesma série e disciplina atualiza a carga horária. */
export async function saveCurriculumItem(actor: Actor, yearId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = curriculumSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireAcademicYear(tx, actor, "school.configure", yearId);
    const { gradeLevelId, subjectId, annualHours } = data;
    const active =
      (await tx.gradeLevel.count({ where: { id: gradeLevelId, archivedAt: null } })) &&
      (await tx.subject.count({ where: { id: subjectId, archivedAt: null } }));
    if (!active) throw new DomainError("archived", "A série ou a disciplina está inativa.");
    const item = await tx.curriculum.upsert({
      where: {
        academicYearId_gradeLevelId_subjectId: { academicYearId: yearId, gradeLevelId, subjectId },
      },
      create: { ...data, academicYearId: yearId, tenantId: actor.tenantId },
      update: { annualHours },
    });
    await recordAction(tx, actor, "curriculum.saved", "Curriculum", item.id);
  });
}

export async function removeCurriculumItem(actor: Actor, itemId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    const item = await tx.curriculum.findUnique({ where: { id: itemId } });
    if (!item) throw notFound();
    await requireAcademicYear(tx, actor, "school.configure", item.academicYearId);
    const assigned = await tx.teachingAssignment.count({
      where: {
        subjectId: item.subjectId,
        classGroup: { academicYearId: item.academicYearId, gradeLevelId: item.gradeLevelId },
      },
    });
    if (assigned) {
      throw new DomainError("in_use", "Há professor atribuído a essa disciplina em uma turma.");
    }
    await tx.curriculum.delete({ where: { id: itemId } });
    await recordAction(tx, actor, "curriculum.removed", "Curriculum", itemId);
  });
}

/* Direção vê os professores das suas escolas. */
function visibleTeachers(actor: Actor) {
  const scope = schoolScope(actor);
  return scope ? { schools: { some: { schoolId: scope } } } : {};
}

export async function listTeachers(actor: Actor, { archived = false } = {}) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.teacher.findMany({
      where: { ...visibleTeachers(actor), archivedAt: archived ? { not: null } : null },
      orderBy: { name: "asc" },
      include: {
        schools: { include: { school: true } },
        subjects: { include: { subject: true } },
      },
    }),
  );
}

export async function getTeacher(actor: Actor, teacherId: string) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.teacher.findFirst({
      where: { id: teacherId, ...visibleTeachers(actor) },
      include: { schools: true, subjects: true },
    }),
  );
}

async function setLinks(
  tx: TenantTransaction,
  tenantId: string,
  teacherId: string,
  schoolIds: string[],
  subjectIds: string[],
) {
  await tx.teacherSchool.createMany({
    data: schoolIds.map((schoolId) => ({ tenantId, teacherId, schoolId })),
    skipDuplicates: true,
  });
  await tx.teacherSubject.deleteMany({ where: { teacherId } });
  await tx.teacherSubject.createMany({
    data: subjectIds.map((subjectId) => ({ tenantId, teacherId, subjectId })),
  });
}

export async function createTeacher(actor: Actor, input: unknown) {
  authorize(actor, "school.configure");
  const { schoolIds, subjectIds, ...data } = teacherSchema.parse(input);
  schoolIds.forEach((id) => authorizeSchool(actor, "school.configure", id));
  await withTenant(actor.tenantId, async (tx) => {
    for (const schoolId of schoolIds) await requireActiveSchool(tx, schoolId);
    const teacher = await tx.teacher.create({ data: { ...data, tenantId: actor.tenantId } });
    await setLinks(tx, actor.tenantId, teacher.id, schoolIds, subjectIds);
    await recordAction(tx, actor, "teacher.created", "Teacher", teacher.id);
  });
}

export async function updateTeacher(actor: Actor, teacherId: string, input: unknown) {
  authorize(actor, "school.configure");
  const { schoolIds, subjectIds, ...data } = teacherSchema.parse(input);
  schoolIds.forEach((id) => authorizeSchool(actor, "school.configure", id));
  await withTenant(actor.tenantId, async (tx) => {
    const found = await tx.teacher.findFirst({
      where: { id: teacherId, ...visibleTeachers(actor) },
    });
    if (!found) throw notFound();
    await tx.teacher.update({ where: { id: teacherId }, data });
    /* Não dá para sair de uma escola onde ainda há aulas atribuídas. */
    const removed = await tx.teachingAssignment.count({
      where: {
        teacherId,
        classGroup: {
          academicYear: {
            AND: [{ schoolId: { notIn: schoolIds } }, { schoolId: schoolScope(actor) }],
          },
        },
      },
    });
    if (removed) {
      throw new DomainError("in_use", "Retire as aulas atribuídas antes de tirar a escola.");
    }
    /* Vínculos com escolas que a pessoa não administra são preservados. */
    await tx.teacherSchool.deleteMany({ where: { teacherId, schoolId: schoolScope(actor) } });
    await setLinks(tx, actor.tenantId, teacherId, schoolIds, subjectIds);
    await recordAction(tx, actor, "teacher.updated", "Teacher", teacherId);
  });
}

/* Carrega a turma e confere o acesso à escola dela. */
export async function requireClassGroup(
  tx: TenantTransaction,
  actor: Actor,
  permission: Permission,
  classGroupId: string,
) {
  const group = await tx.classGroup.findUnique({
    where: { id: classGroupId },
    include: { academicYear: { include: { school: true } }, gradeLevel: true },
  });
  if (!group) throw notFound();
  authorizeSchool(actor, permission, group.academicYear.schoolId);
  return group;
}

const occupancy = { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } as const;

/* A secretaria consulta as turmas para matricular. */
export async function listClassGroups(actor: Actor) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, (tx) =>
    tx.classGroup.findMany({
      where: { academicYear: { schoolId: schoolScope(actor) }, archivedAt: null },
      include: { academicYear: { include: { school: true } }, gradeLevel: true, ...occupancy },
      orderBy: [
        { academicYear: { year: "desc" } },
        { academicYear: { school: { name: "asc" } } },
        { name: "asc" },
      ],
    }),
  );
}

export async function listArchivedClassGroups(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.classGroup.findMany({
      where: { academicYear: { schoolId: schoolScope(actor) }, archivedAt: { not: null } },
      include: { academicYear: { include: { school: true } } },
      orderBy: [{ academicYear: { year: "desc" } }, { name: "asc" }],
    }),
  );
}

export async function getClassGroup(actor: Actor, classGroupId: string) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
    const { academicYearId, gradeLevelId } = group;
    const curriculum = await tx.curriculum.findMany({
      where: { academicYearId, gradeLevelId },
      include: { subject: true },
      orderBy: { subject: { name: "asc" } },
    });
    const assignments = await tx.teachingAssignment.findMany({
      where: { classGroupId },
      include: { teacher: true, subject: true },
      orderBy: { subject: { name: "asc" } },
    });
    const teachers = await tx.teacher.findMany({
      where: { schools: { some: { schoolId: group.academicYear.schoolId } }, archivedAt: null },
      orderBy: { name: "asc" },
    });
    const enrollments = await tx.enrollment.findMany({
      where: { classGroupId, status: "ACTIVE" },
      include: { student: { select: { id: true, name: true } } },
      orderBy: { student: { name: "asc" } },
    });
    const rooms = await tx.room.findMany({
      where: { schoolId: group.academicYear.schoolId, archivedAt: null },
      orderBy: { name: "asc" },
    });
    const room = group.roomId
      ? await tx.room.findUnique({
          where: { id: group.roomId },
          include: {
            classGroups: { where: { archivedAt: null }, include: { academicYear: true } },
          },
        })
      : null;
    const roomWarnings = room
      ? findRoomProblems(
          room.capacity,
          room.classGroups.map((item) => ({
            className: item.name,
            year: item.academicYear.year,
            shift: item.shift,
            classCapacity: item.capacity,
          })),
        ).filter((problem) => problem.includes(group.name))
      : [];
    return {
      ...group,
      rooms,
      roomWarnings,
      subjects: curriculum.filter((item) => !item.subject.archivedAt).map((item) => item.subject),
      assignments,
      teachers,
      enrollments,
    };
  });
}

export async function createClassGroup(actor: Actor, input: unknown) {
  authorize(actor, "school.configure");
  const data = classGroupSchema.parse(input);
  return withTenant(actor.tenantId, async (tx) => {
    const year = await requireAcademicYear(tx, actor, "school.configure", data.academicYearId);
    if (year.school.archivedAt) throw new DomainError("archived", "A escola está inativa.");
    if (!(await tx.gradeLevel.count({ where: { id: data.gradeLevelId, archivedAt: null } }))) {
      throw new DomainError("archived", "A série está inativa.");
    }
    await requireRoomOfSchool(tx, data.roomId, year.schoolId);
    const group = await tx.classGroup.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "class_group.created", "ClassGroup", group.id);
    return group;
  });
}

async function requireRoomOfSchool(tx: TenantTransaction, roomId: string | null, schoolId: string) {
  if (!roomId) return;
  if (!(await tx.room.count({ where: { id: roomId, schoolId, archivedAt: null } }))) {
    throw new DomainError("not_found", "Essa sala não é desta escola ou está inativa.");
  }
}

/* Trava a turma até o fim da transação, para duas matrículas não disputarem a mesma vaga. */
export async function lockClassGroup(tx: TenantTransaction, classGroupId: string) {
  await tx.$queryRaw`select id from class_groups where id = ${classGroupId}::uuid for update`;
}

export async function updateClassGroup(actor: Actor, classGroupId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = classGroupUpdateSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const current = await requireClassGroup(tx, actor, "school.configure", classGroupId);
    /* Manter a sala que já era da turma é permitido, mesmo inativa. */
    if (data.roomId !== current.roomId) {
      await requireRoomOfSchool(tx, data.roomId, current.academicYear.schoolId);
    }
    await lockClassGroup(tx, classGroupId);
    const occupied = await tx.enrollment.count({ where: { classGroupId, status: "ACTIVE" } });
    if (data.capacity < occupied) {
      throw new DomainError("class_full", `A turma já tem ${occupied} alunos.`);
    }
    await tx.classGroup.update({ where: { id: classGroupId }, data });
    await recordAction(tx, actor, "class_group.updated", "ClassGroup", classGroupId, {
      capacity: data.capacity,
    });
  });
}

export async function assignTeacher(actor: Actor, classGroupId: string, input: unknown) {
  authorize(actor, "school.configure");
  const { subjectId, teacherId } = assignmentSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "school.configure", classGroupId);
    const { academicYearId, gradeLevelId } = group;
    const inCurriculum = await tx.curriculum.count({
      where: { academicYearId, gradeLevelId, subjectId },
    });
    if (!inCurriculum) {
      throw new DomainError("not_in_curriculum", "A disciplina não está na matriz desta série.");
    }
    const inSchool = await tx.teacherSchool.count({
      where: { teacherId, schoolId: group.academicYear.schoolId, teacher: { archivedAt: null } },
    });
    if (!inSchool) {
      throw new DomainError("not_found", "O professor não está vinculado a esta escola.");
    }
    await tx.teachingAssignment.upsert({
      where: { classGroupId_subjectId: { classGroupId, subjectId } },
      create: { tenantId: actor.tenantId, classGroupId, subjectId, teacherId },
      update: { teacherId },
    });
    await recordAction(tx, actor, "teaching.assigned", "ClassGroup", classGroupId, {
      subjectId,
      teacherId,
    });
  });
}

export async function unassignTeacher(actor: Actor, classGroupId: string, subjectId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    await requireClassGroup(tx, actor, "school.configure", classGroupId);
    await tx.teachingAssignment.deleteMany({ where: { classGroupId, subjectId } });
    await recordAction(tx, actor, "teaching.unassigned", "ClassGroup", classGroupId, { subjectId });
  });
}

const classContext = {
  academicYear: { include: { school: true, terms: { orderBy: { number: "asc" } } } },
  gradeLevel: true,
} as const;

/* Cadastro de professor ligado à pessoa que está usando o sistema. */
async function teacherOf(tx: TenantTransaction, email: string | null) {
  if (!email) return null;
  /* Professor inativo perde o acesso às turmas. */
  return tx.teacher.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, archivedAt: null },
  });
}

/*
 * Quem lança chamada e nota: o professor da turma (e da disciplina, quando ela
 * é informada) ou a direção da escola, para corrigir.
 */
export async function requireTeaching(
  tx: TenantTransaction,
  actor: Actor,
  email: string | null,
  classGroupId: string,
  subjectId: string | null,
) {
  if (actor.role !== "TEACHER") {
    await requireClassGroup(tx, actor, "gradebook.correct", classGroupId);
  } else {
    authorize(actor, "gradebook.write");
    const teacher = await teacherOf(tx, email);
    const assignment =
      teacher &&
      (await tx.teachingAssignment.findFirst({
        where: { classGroupId, teacherId: teacher.id, subjectId: subjectId ?? undefined },
      }));
    if (!assignment) throw new DomainError("forbidden", "Esta turma não está atribuída a você.");
  }
  const group = await tx.classGroup.findUnique({
    where: { id: classGroupId },
    include: classContext,
  });
  if (!group) throw notFound();
  return group;
}

/* Turmas e disciplinas do professor, para a tela inicial. */
export async function listMyAssignments(actor: Actor) {
  authorize(actor, "gradebook.write");
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const teacher = await teacherOf(tx, email);
    if (!teacher) return [];
    return tx.teachingAssignment.findMany({
      where: { teacherId: teacher.id },
      include: { subject: true, classGroup: { include: classContext } },
      orderBy: [{ classGroup: { name: "asc" } }, { subject: { name: "asc" } }],
    });
  });
}

export function termOfDate<T extends { startsOn: Date; endsOn: Date }>(terms: T[], date: Date): T {
  const term = terms.find((item) => date >= item.startsOn && date <= item.endsOn);
  if (!term) throw new DomainError("outside_term", "A data não está em nenhum período letivo.");
  return term;
}

/* Período fechado não aceita alteração sem reabertura. */
export async function requireOpenTerm(tx: TenantTransaction, classGroupId: string, termId: string) {
  const closing = await tx.periodClosing.findUnique({
    where: { classGroupId_termId: { classGroupId, termId } },
  });
  if (closing) {
    throw new DomainError("period_closed", "Este período está fechado. Peça a reabertura.");
  }
}

export async function setAttendanceMode(actor: Actor, gradeLevelId: string, input: unknown) {
  authorize(actor, "catalog.manage");
  const { attendanceMode } = attendanceModeSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await tx.gradeLevel.update({ where: { id: gradeLevelId }, data: { attendanceMode } });
    await recordAction(tx, actor, "grade_level.attendance_mode", "GradeLevel", gradeLevelId);
  });
}

/*
 * Sem `confirm`, só confere. Com `confirm`, grava tudo de uma vez, e somente se
 * nenhuma linha tiver erro.
 */
export async function importTeachers(
  actor: Actor,
  schoolId: string,
  file: { name: string; content: Buffer },
  { confirm }: { confirm: boolean },
) {
  authorizeSchool(actor, "school.configure", schoolId);
  const rows = await readTeacherRows(file.content, file.name);

  return withTenant(
    actor.tenantId,
    async (tx) => {
      if (!(await tx.school.count({ where: { id: schoolId, archivedAt: null } }))) {
        throw new DomainError("not_found", "Escola não encontrada ou inativa.");
      }
      const subjects = await tx.subject.findMany({ where: { archivedAt: null } });
      const teachers = await tx.teacher.findMany({ include: { schools: true } });
      const { parsed, errors } = validateTeacherRows(rows, {
        subjects,
        teachers: teachers.map((item) => ({
          name: item.name,
          email: item.email,
          inSchool: item.schools.some((link) => link.schoolId === schoolId),
        })),
      });
      const imported = confirm && errors.length === 0;
      if (imported) {
        const tenantId = actor.tenantId;
        const data = parsed.map((row) => ({ ...row, id: randomUUID() }));
        await tx.teacher.createMany({
          data: data.map(({ id, name, email }) => ({ id, tenantId, name, email })),
        });
        await tx.teacherSchool.createMany({
          data: data.map(({ id }) => ({ tenantId, teacherId: id, schoolId })),
        });
        await tx.teacherSubject.createMany({
          data: data.flatMap(({ id, subjectIds }) =>
            subjectIds.map((subjectId) => ({ tenantId, teacherId: id, subjectId })),
          ),
        });
        await recordAction(tx, actor, "teachers.imported", "School", schoolId, {
          count: data.length,
        });
      }
      return {
        imported,
        total: rows.length,
        errorCount: errors.length,
        errors: errors.slice(0, 100),
        sample: parsed.slice(0, 10).map((row) => ({ line: row.line, name: row.name })),
      };
    },
    { timeout: 60_000 },
  );
}
