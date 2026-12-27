import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireAcademicYear } from "@/modules/school/service";
import {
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
  authorize(actor, "school.configure");
  const data = courseSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const course = await tx.course.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "course.created", "Course", course.id);
  });
}

export async function createGradeLevel(actor: Actor, input: unknown) {
  authorize(actor, "school.configure");
  const data = gradeLevelSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const grade = await tx.gradeLevel.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "grade_level.created", "GradeLevel", grade.id);
  });
}

export async function createSubject(actor: Actor, input: unknown) {
  authorize(actor, "school.configure");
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
    /* Vínculos com escolas que a pessoa não administra são preservados. */
    await tx.teacherSchool.deleteMany({ where: { teacherId, schoolId: schoolScope(actor) } });
    await setLinks(tx, actor.tenantId, teacherId, schoolIds, subjectIds);
    await recordAction(tx, actor, "teacher.updated", "Teacher", teacherId);
  });
}
