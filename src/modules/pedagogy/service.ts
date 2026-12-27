import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { today } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireClassGroup, requireTeaching } from "@/modules/academic/service";
import { countAttendance } from "@/modules/attendance/service";
import { attendancePercent } from "@/modules/assessment/calc";
import { getUserEmail } from "@/modules/identity/service";
import { listSchoolDays } from "@/modules/school/calendar";
import { lateLessons } from "./diary";
import { occurrenceSchema, planSchema, slotSchema } from "./schemas";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

/* ---------- Grade de horários ---------- */

export async function getTimetable(actor: Actor, classGroupId: string) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "school.configure", classGroupId);
    const slots = await tx.timetableSlot.findMany({
      where: { classGroupId },
      include: { subject: true },
      orderBy: [{ weekday: "asc" }, { period: "asc" }],
    });
    const subjects = await tx.curriculum.findMany({
      where: { academicYearId: group.academicYearId, gradeLevelId: group.gradeLevelId },
      include: { subject: true },
      orderBy: { subject: { name: "asc" } },
    });
    return {
      group,
      slots,
      subjects: subjects.map((item) => item.subject),
      conflicts: await findConflicts(tx, classGroupId, group.academicYear.year),
    };
  });
}

/* Mesmo professor no mesmo dia e horário em outra turma do ano. */
async function findConflicts(tx: TenantTransaction, classGroupId: string, year: number) {
  const slots = await tx.timetableSlot.findMany({
    where: { classGroup: { academicYear: { year }, archivedAt: null } },
    include: { classGroup: { include: { assignments: { include: { teacher: true } } } } },
  });
  const teacherOf = (slot: (typeof slots)[number]) =>
    slot.classGroup.assignments.find((item) => item.subjectId === slot.subjectId)?.teacher;
  const conflicts = [];
  for (const own of slots.filter((slot) => slot.classGroupId === classGroupId)) {
    const teacher = teacherOf(own);
    if (!teacher) continue;
    for (const other of slots) {
      if (
        other.classGroupId !== classGroupId &&
        other.weekday === own.weekday &&
        other.period === own.period &&
        teacherOf(other)?.id === teacher.id
      ) {
        conflicts.push({
          weekday: own.weekday,
          period: own.period,
          teacher: teacher.name,
          className: other.classGroup.name,
        });
      }
    }
  }
  return conflicts;
}

/* Um horário por turma: gravar de novo troca a disciplina. */
export async function saveSlot(actor: Actor, classGroupId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = slotSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "school.configure", classGroupId);
    const inMatrix = await tx.curriculum.findFirst({
      where: {
        academicYearId: group.academicYearId,
        gradeLevelId: group.gradeLevelId,
        subjectId: data.subjectId,
      },
    });
    if (!inMatrix) {
      throw new DomainError("not_in_curriculum", "A disciplina não está na matriz da série.");
    }
    const { weekday, period, subjectId } = data;
    const slot = await tx.timetableSlot.upsert({
      where: { classGroupId_weekday_period: { classGroupId, weekday, period } },
      create: { tenantId: actor.tenantId, classGroupId, subjectId, weekday, period },
      update: { subjectId },
    });
    await recordAction(tx, actor, "timetable.saved", "TimetableSlot", slot.id);
  });
}

export async function removeSlot(actor: Actor, slotId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    const slot = await tx.timetableSlot.findUnique({ where: { id: slotId } });
    if (!slot) throw notFound();
    await requireClassGroup(tx, actor, "school.configure", slot.classGroupId);
    await tx.timetableSlot.delete({ where: { id: slotId } });
    await recordAction(tx, actor, "timetable.removed", "TimetableSlot", slotId);
  });
}

/* ---------- Planejamento de aula ---------- */

export async function listPlans(actor: Actor, classGroupId: string, subjectId: string) {
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireTeaching(tx, actor, email, classGroupId, subjectId);
    const subject = await tx.subject.findUniqueOrThrow({ where: { id: subjectId } });
    const plans = await tx.lessonPlan.findMany({
      where: { classGroupId, subjectId },
      orderBy: { date: "desc" },
    });
    return { group, subject, plans };
  });
}

export async function savePlan(actor: Actor, classGroupId: string, input: unknown) {
  const { subjectId, date, content } = planSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    await requireTeaching(tx, actor, email, classGroupId, subjectId);
    const plan = await tx.lessonPlan.upsert({
      where: { classGroupId_subjectId_date: { classGroupId, subjectId, date } },
      create: { tenantId: actor.tenantId, classGroupId, subjectId, date, content },
      update: { content },
    });
    await recordAction(tx, actor, "lesson_plan.saved", "LessonPlan", plan.id);
  });
}

/* ---------- Ocorrências ---------- */

/* Professor registra só para aluno das suas turmas; direção, das suas escolas. */
async function requireOccurrenceAccess(
  tx: TenantTransaction,
  actor: Actor,
  email: string | null,
  studentId: string,
) {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    include: { enrollments: { where: { status: "ACTIVE" } } },
  });
  if (!student) throw notFound();
  if (actor.role !== "TEACHER") {
    authorizeSchool(actor, "occurrence.write", student.schoolId);
    return student;
  }
  authorize(actor, "occurrence.write");
  const assignment =
    email &&
    (await tx.teachingAssignment.findFirst({
      where: {
        classGroupId: { in: student.enrollments.map((item) => item.classGroupId) },
        teacher: { email: { equals: email, mode: "insensitive" } },
      },
    }));
  if (!assignment) throw new DomainError("forbidden", "Este aluno não é das suas turmas.");
  return student;
}

export async function addOccurrence(actor: Actor, studentId: string, input: unknown) {
  authorize(actor, "occurrence.write");
  const data = occurrenceSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    const student = await requireOccurrenceAccess(tx, actor, email, studentId);
    const occurrence = await tx.occurrence.create({
      data: {
        tenantId: actor.tenantId,
        studentId,
        schoolId: student.schoolId,
        date: data.date,
        kind: data.kind,
        description: data.description,
        sharedWithFamily: data.sharedWithFamily === "yes",
        authorUserId: actor.userId,
      },
    });
    await recordAction(tx, actor, "occurrence.created", "Occurrence", occurrence.id);
  });
}

/* O professor vê o que ele mesmo registrou; a direção, tudo da escola. */
export async function listOccurrences(actor: Actor, studentId: string) {
  authorize(actor, "occurrence.write");
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const student = await requireOccurrenceAccess(tx, actor, email, studentId);
    const items = await tx.occurrence.findMany({
      where: {
        studentId,
        ...(actor.role === "TEACHER"
          ? { authorUserId: actor.userId }
          : { schoolId: schoolScope(actor) }),
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    return { name: student.name, items };
  });
}

/* Alunos das turmas do professor, para registrar ocorrência. */
export async function listClassStudents(actor: Actor, classGroupId: string) {
  authorize(actor, "occurrence.write");
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireTeaching(tx, actor, email, classGroupId, null);
    const enrollments = await tx.enrollment.findMany({
      where: { classGroupId, status: "ACTIVE" },
      select: { student: { select: { id: true, name: true } } },
      orderBy: { student: { name: "asc" } },
    });
    return { group, students: enrollments.map((item) => item.student) };
  });
}

/* ---------- Painel da direção ---------- */

export async function getDashboard(actor: Actor, currentDay = today()) {
  authorize(actor, "school.configure");
  return withTenant(
    actor.tenantId,
    async (tx) => {
      const groups = await tx.classGroup.findMany({
        where: {
          archivedAt: null,
          academicYear: {
            schoolId: schoolScope(actor),
            year: Number(currentDay.slice(0, 4)),
          },
        },
        include: {
          gradeLevel: true,
          academicYear: { include: { school: true, terms: true, days: true } },
          timetable: { include: { subject: true } },
          lessons: { select: { subjectId: true, date: true, content: true } },
          enrollments: {
            where: { status: "ACTIVE" },
            include: { student: true, termResults: true },
          },
        },
        orderBy: { name: "asc" },
      });
      const totals = await countAttendance(
        tx,
        groups.flatMap((group) => group.enrollments.map((item) => item.id)),
      );
      return groups.map((group) => {
        const { terms, days, school, minimumAttendance, passingAverage } = group.academicYear;
        const late = lateLessons({
          slots: group.timetable,
          schoolDays: listSchoolDays(terms, days),
          lessons: group.lessons.map((lesson) => ({
            classGroupId: group.id,
            subjectId: lesson.subjectId,
            date: lesson.date.toISOString().slice(0, 10),
            content: lesson.content,
          })),
          today: currentDay,
          dailyClasses: new Set(group.gradeLevel.attendanceMode === "DAILY" ? [group.id] : []),
        });
        const subjectNames = new Map(
          group.timetable.map((slot) => [slot.subjectId, slot.subject.name]),
        );
        const absences = [];
        const lowGrades = [];
        for (const enrollment of group.enrollments) {
          const { id, student } = enrollment;
          const total = totals.get(id);
          const percent = total && attendancePercent(total.present, total.total);
          if (percent?.lessThan(minimumAttendance)) {
            absences.push({ id: student.id, name: student.name, percent: percent.toFixed(1) });
          }
          const below = enrollment.termResults.filter((item) =>
            item.average.lessThan(passingAverage),
          ).length;
          if (below > 0) lowGrades.push({ id: student.id, name: student.name, count: below });
        }
        return {
          id: group.id,
          name: group.name,
          school: school.name,
          absences,
          lowGrades,
          late: late.map((item) => ({
            date: item.date,
            subject: item.subjectId ? (subjectNames.get(item.subjectId) ?? "") : "Turma",
          })),
        };
      });
    },
    { timeout: 30_000 },
  );
}
