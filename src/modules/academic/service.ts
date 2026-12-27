import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import type { Permission } from "@/modules/identity/permissions";
import { getUserEmail } from "@/modules/identity/service";
import { requireAcademicYear } from "@/modules/school/service";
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

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

/* Cursos, séries e disciplinas valem para a rede toda. */
export async function getCatalog(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => ({
    courses: await tx.course.findMany({
      orderBy: { name: "asc" },
      include: { gradeLevels: { orderBy: [{ position: "asc" }, { name: "asc" }] } },
    }),
    subjects: await tx.subject.findMany({ orderBy: { name: "asc" } }),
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

export async function listTeachers(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.teacher.findMany({
      where: visibleTeachers(actor),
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
      where: { academicYear: { schoolId: schoolScope(actor) } },
      include: { academicYear: { include: { school: true } }, gradeLevel: true, ...occupancy },
      orderBy: [
        { academicYear: { year: "desc" } },
        { academicYear: { school: { name: "asc" } } },
        { name: "asc" },
      ],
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
      where: { schools: { some: { schoolId: group.academicYear.schoolId } } },
      orderBy: { name: "asc" },
    });
    const enrollments = await tx.enrollment.findMany({
      where: { classGroupId, status: "ACTIVE" },
      include: { student: { select: { id: true, name: true } } },
      orderBy: { student: { name: "asc" } },
    });
    return {
      ...group,
      subjects: curriculum.map((item) => item.subject),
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
    await requireAcademicYear(tx, actor, "school.configure", data.academicYearId);
    const group = await tx.classGroup.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "class_group.created", "ClassGroup", group.id);
    return group;
  });
}

/* Trava a turma até o fim da transação, para duas matrículas não disputarem a mesma vaga. */
export async function lockClassGroup(tx: TenantTransaction, classGroupId: string) {
  await tx.$queryRaw`select id from class_groups where id = ${classGroupId}::uuid for update`;
}

export async function updateClassGroup(actor: Actor, classGroupId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = classGroupUpdateSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireClassGroup(tx, actor, "school.configure", classGroupId);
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
      where: { teacherId, schoolId: group.academicYear.schoolId },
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
  return tx.teacher.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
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
