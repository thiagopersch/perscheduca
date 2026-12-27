import "server-only";
import { recordAction } from "@/lib/audit";
import type { Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireOpenTerm, requireTeaching, termOfDate } from "@/modules/academic/service";
import { listRoll } from "@/modules/enrollment/service";
import { getUserEmail } from "@/modules/identity/service";
import { rollSchema, saveRollSchema } from "./schemas";

async function loadRoll(
  tx: TenantTransaction,
  actor: Actor,
  email: string | null,
  input: { classGroupId: string; subjectId: string | null; date: Date },
) {
  const { classGroupId, date } = input;
  const group = await requireTeaching(tx, actor, email, classGroupId, input.subjectId);
  const daily = group.gradeLevel.attendanceMode === "DAILY";
  if (!daily && !input.subjectId) {
    throw new DomainError("subject_required", "Escolha a disciplina.");
  }
  const subjectId = daily ? null : input.subjectId;
  const term = termOfDate(group.academicYear.terms, date);
  const lesson = await tx.lesson.findFirst({
    where: { classGroupId, subjectId, date },
    include: { records: true },
  });
  const students = await listRoll(tx, classGroupId, date);
  return { group, daily, subjectId, term, lesson, students };
}

/* A chamada começa com todos presentes. */
export async function getRoll(actor: Actor, input: unknown) {
  const query = rollSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const { group, daily, term, lesson, students } = await loadRoll(tx, actor, email, query);
    const closing = await tx.periodClosing.findUnique({
      where: { classGroupId_termId: { classGroupId: group.id, termId: term.id } },
    });
    const absent = new Set(
      lesson?.records.filter((record) => !record.present).map((record) => record.enrollmentId),
    );
    return {
      className: group.name,
      daily,
      closed: closing !== null,
      recorded: lesson !== null,
      periods: lesson?.periods ?? 1,
      content: lesson?.content ?? "",
      students: students.map((student) => ({
        ...student,
        present: !absent.has(student.enrollmentId),
      })),
    };
  });
}

/* Gravar de novo o mesmo dia corrige a chamada; não duplica. */
export async function saveRoll(actor: Actor, input: unknown) {
  const data = saveRollSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    if (data.key) {
      const { count } = await tx.syncOperation.createMany({
        data: [{ tenantId: actor.tenantId, key: data.key }],
        skipDuplicates: true,
      });
      if (count === 0) return { duplicate: true };
    }
    const { group, daily, subjectId, term, lesson, students } = await loadRoll(
      tx,
      actor,
      email,
      data,
    );
    await requireOpenTerm(tx, group.id, term.id);
    const periods = daily ? 1 : data.periods;
    const known = new Set(students.map((student) => student.enrollmentId));
    if (data.absentIds.some((id) => !known.has(id))) {
      throw new DomainError("unknown_student", "Há um aluno que não está nesta turma nesta data.");
    }
    const id =
      lesson?.id ??
      (
        await tx.lesson.create({
          data: {
            tenantId: actor.tenantId,
            classGroupId: group.id,
            subjectId,
            date: data.date,
            periods,
          },
        })
      ).id;
    await tx.lesson.update({ where: { id }, data: { periods, content: data.content } });
    await tx.attendanceRecord.deleteMany({ where: { lessonId: id } });
    await tx.attendanceRecord.createMany({
      data: students.map((student) => ({
        tenantId: actor.tenantId,
        lessonId: id,
        enrollmentId: student.enrollmentId,
        present: !data.absentIds.includes(student.enrollmentId),
      })),
    });
    await recordAction(tx, actor, "attendance.saved", "Lesson", id, {
      students: students.length,
      absent: data.absentIds.length,
    });
    return { duplicate: false };
  });
}

/* Aulas dadas e presenças de cada matrícula no ano. */
export async function countAttendance(
  tx: TenantTransaction,
  enrollmentIds: string[],
  range?: { from: Date; to: Date },
) {
  const records = await tx.attendanceRecord.findMany({
    where: {
      enrollmentId: { in: enrollmentIds },
      ...(range && { lesson: { date: { gte: range.from, lte: range.to } } }),
    },
    select: { enrollmentId: true, present: true, lesson: { select: { periods: true } } },
  });
  const totals = new Map<string, { present: number; total: number }>();
  for (const { enrollmentId, present, lesson } of records) {
    const current = totals.get(enrollmentId) ?? { present: 0, total: 0 };
    current.total += lesson.periods;
    if (present) current.present += lesson.periods;
    totals.set(enrollmentId, current);
  }
  return totals;
}
