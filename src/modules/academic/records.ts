/*
 * Editar, excluir, inativar, reativar e salas. O que nunca foi usado é excluído
 * de vez; o que tem histórico só é inativado.
 */
import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireActiveSchool } from "@/modules/school/service";
import { courseSchema, gradeLevelUpdateSchema, roomSchema, subjectSchema } from "./schemas";

export type Removal = "deleted" | "archived";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

export async function updateCourse(actor: Actor, courseId: string, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = courseSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await tx.course.update({ where: { id: courseId }, data });
    await recordAction(tx, actor, "course.updated", "Course", courseId);
  });
}

export async function updateGradeLevel(actor: Actor, gradeLevelId: string, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = gradeLevelUpdateSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await tx.gradeLevel.update({ where: { id: gradeLevelId }, data });
    await recordAction(tx, actor, "grade_level.updated", "GradeLevel", gradeLevelId);
  });
}

export async function updateSubject(actor: Actor, subjectId: string, input: unknown) {
  authorize(actor, "catalog.manage");
  const data = subjectSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await tx.subject.update({ where: { id: subjectId }, data });
    await recordAction(tx, actor, "subject.updated", "Subject", subjectId);
  });
}

export async function removeCourse(actor: Actor, courseId: string): Promise<Removal> {
  authorize(actor, "catalog.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const used = await tx.gradeLevel.count({ where: { courseId } });
    if (used) await tx.course.update({ where: { id: courseId }, data: { archivedAt: new Date() } });
    else await tx.course.delete({ where: { id: courseId } });
    return removed(tx, actor, "course", "Course", courseId, used > 0);
  });
}

export async function removeGradeLevel(actor: Actor, gradeLevelId: string): Promise<Removal> {
  authorize(actor, "catalog.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const where = { gradeLevelId };
    const used = (await tx.classGroup.count({ where })) + (await tx.curriculum.count({ where }));
    if (used) {
      await tx.gradeLevel.update({
        where: { id: gradeLevelId },
        data: { archivedAt: new Date() },
      });
    } else await tx.gradeLevel.delete({ where: { id: gradeLevelId } });
    return removed(tx, actor, "grade_level", "GradeLevel", gradeLevelId, used > 0);
  });
}

export async function removeSubject(actor: Actor, subjectId: string): Promise<Removal> {
  authorize(actor, "catalog.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const where = { subjectId };
    /* Uma de cada vez: a transação usa uma só conexão. */
    let used = await tx.curriculum.count({ where });
    used += await tx.teachingAssignment.count({ where });
    used += await tx.lesson.count({ where });
    used += await tx.assessment.count({ where });
    used += await tx.termRecovery.count({ where });
    used += await tx.finalExam.count({ where });
    used += await tx.termResult.count({ where });
    used += await tx.timetableSlot.count({ where });
    used += await tx.lessonPlan.count({ where });
    if (used) {
      await tx.subject.update({ where: { id: subjectId }, data: { archivedAt: new Date() } });
    } else await tx.subject.delete({ where: { id: subjectId } });
    return removed(tx, actor, "subject", "Subject", subjectId, used > 0);
  });
}

export async function removeClassGroup(actor: Actor, classGroupId: string): Promise<Removal> {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    const group = await tx.classGroup.findUnique({
      where: { id: classGroupId },
      include: { academicYear: true },
    });
    if (!group) throw notFound();
    authorizeSchool(actor, "school.configure", group.academicYear.schoolId);
    /* Trava a turma: ninguém matricula enquanto se decide. */
    await tx.$queryRaw`select id from class_groups where id = ${classGroupId}::uuid for update`;
    const where = { classGroupId };
    if (await tx.enrollment.count({ where: { classGroupId, status: "ACTIVE" } })) {
      throw new DomainError("in_use", "A turma tem alunos matriculados. Encerre as matrículas.");
    }
    let used = await tx.enrollment.count({ where });
    used += await tx.lesson.count({ where });
    used += await tx.assessment.count({ where });
    used += await tx.periodClosing.count({ where });
    used += await tx.documentBatch.count({ where });
    used += await tx.timetableSlot.count({ where });
    used += await tx.lessonPlan.count({ where });
    used += await tx.announcement.count({ where });
    if (used) {
      await tx.classGroup.update({ where: { id: classGroupId }, data: { archivedAt: new Date() } });
    } else await tx.classGroup.delete({ where: { id: classGroupId } });
    return removed(tx, actor, "class_group", "ClassGroup", classGroupId, used > 0);
  });
}

export async function removeTeacher(actor: Actor, teacherId: string): Promise<Removal> {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    await requireTeacher(tx, actor, teacherId);
    const used = await tx.teachingAssignment.count({ where: { teacherId } });
    if (used) {
      await tx.teacher.update({ where: { id: teacherId }, data: { archivedAt: new Date() } });
    } else await tx.teacher.delete({ where: { id: teacherId } });
    return removed(tx, actor, "teacher", "Teacher", teacherId, used > 0);
  });
}

/* Quem atende outra escola só pode ser removido por quem administra todas. */
async function requireTeacher(tx: TenantTransaction, actor: Actor, teacherId: string) {
  const teacher = await tx.teacher.findUnique({
    where: { id: teacherId },
    include: { schools: true },
  });
  const ids = actor.schoolIds;
  if (!teacher || (ids !== "all" && !teacher.schools.some((l) => ids.includes(l.schoolId)))) {
    throw notFound();
  }
  if (ids !== "all" && teacher.schools.some((link) => !ids.includes(link.schoolId))) {
    throw new DomainError("forbidden", "Este professor também atende outra escola.");
  }
}

export type CatalogKind = "course" | "gradeLevel" | "subject";

export async function restoreCatalogItem(actor: Actor, kind: CatalogKind, id: string) {
  authorize(actor, "catalog.manage");
  await withTenant(actor.tenantId, async (tx) => {
    const args = { where: { id }, data: { archivedAt: null } };
    if (kind === "course") await tx.course.update(args);
    else if (kind === "gradeLevel") await tx.gradeLevel.update(args);
    else await tx.subject.update(args);
    await recordAction(tx, actor, "catalog.restored", kind, id);
  });
}

export async function restoreClassGroup(actor: Actor, classGroupId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    const group = await tx.classGroup.findUnique({
      where: { id: classGroupId },
      include: { academicYear: true },
    });
    if (!group) throw notFound();
    authorizeSchool(actor, "school.configure", group.academicYear.schoolId);
    await tx.classGroup.update({ where: { id: classGroupId }, data: { archivedAt: null } });
    await recordAction(tx, actor, "class_group.restored", "ClassGroup", classGroupId);
  });
}

export async function restoreTeacher(actor: Actor, teacherId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    await requireTeacher(tx, actor, teacherId);
    await tx.teacher.update({ where: { id: teacherId }, data: { archivedAt: null } });
    await recordAction(tx, actor, "teacher.restored", "Teacher", teacherId);
  });
}

async function removed(
  tx: TenantTransaction,
  actor: Actor,
  prefix: string,
  entity: string,
  id: string,
  archived: boolean,
): Promise<Removal> {
  const outcome: Removal = archived ? "archived" : "deleted";
  await recordAction(tx, actor, `${prefix}.${outcome}`, entity, id);
  return outcome;
}

/* Salas. */

export async function listRooms(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.room.findMany({
      where: { schoolId: schoolScope(actor) },
      include: {
        school: true,
        classGroups: {
          where: { archivedAt: null },
          include: { academicYear: true },
          orderBy: { name: "asc" },
        },
      },
      orderBy: [{ school: { name: "asc" } }, { name: "asc" }],
    }),
  );
}

export async function createRoom(actor: Actor, input: unknown) {
  authorize(actor, "school.configure");
  const data = roomSchema.parse(input);
  authorizeSchool(actor, "school.configure", data.schoolId);
  await withTenant(actor.tenantId, async (tx) => {
    await requireActiveSchool(tx, data.schoolId);
    const room = await tx.room.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "room.created", "Room", room.id);
  });
}

async function requireRoom(tx: TenantTransaction, actor: Actor, roomId: string) {
  const room = await tx.room.findUnique({ where: { id: roomId } });
  if (!room) throw notFound();
  authorizeSchool(actor, "school.configure", room.schoolId);
  return room;
}

export async function updateRoom(actor: Actor, roomId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = roomSchema.omit({ schoolId: true }).parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireRoom(tx, actor, roomId);
    await tx.room.update({ where: { id: roomId }, data });
    await recordAction(tx, actor, "room.updated", "Room", roomId);
  });
}

export async function removeRoom(actor: Actor, roomId: string): Promise<Removal> {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    await requireRoom(tx, actor, roomId);
    const used = await tx.classGroup.count({ where: { roomId } });
    if (used) await tx.room.update({ where: { id: roomId }, data: { archivedAt: new Date() } });
    else await tx.room.delete({ where: { id: roomId } });
    return removed(tx, actor, "room", "Room", roomId, used > 0);
  });
}

export async function restoreRoom(actor: Actor, roomId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    await requireRoom(tx, actor, roomId);
    await tx.room.update({ where: { id: roomId }, data: { archivedAt: null } });
    await recordAction(tx, actor, "room.restored", "Room", roomId);
  });
}
