import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import {
  requireClassGroup,
  requireOpenTerm,
  requireTeaching,
  termOfDate,
} from "@/modules/academic/service";
import { countAttendance } from "@/modules/attendance/service";
import { listActiveRoster } from "@/modules/enrollment/service";
import { getUserEmail } from "@/modules/identity/service";
import { attendancePercent, finalResult, termAverage } from "./calc";
import {
  assessmentSchema,
  examSchema,
  periodSchema,
  recoverySchema,
  reopenSchema,
  scoreSchema,
} from "./schemas";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

/* Grade de notas de uma turma e disciplina em um período. */
export async function getGradebook(
  actor: Actor,
  classGroupId: string,
  subjectId: string,
  termId?: string,
) {
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireTeaching(tx, actor, email, classGroupId, subjectId);
    const { terms } = group.academicYear;
    const term = terms.find((item) => item.id === termId) ?? terms[0];
    if (!term) throw new DomainError("no_terms", "Este ano letivo ainda não tem períodos.");
    const subject = await tx.subject.findUniqueOrThrow({ where: { id: subjectId } });
    const roster = await listActiveRoster(tx, classGroupId);
    const assessments = await tx.assessment.findMany({
      where: { classGroupId, subjectId, termId: term.id },
      orderBy: [{ date: "asc" }, { name: "asc" }],
    });
    const enrollmentIds = roster.map((student) => student.enrollmentId);
    const scores = await tx.score.findMany({
      where: {
        enrollmentId: { in: enrollmentIds },
        assessment: { subjectId, termId: term.id },
      },
      include: { assessment: { select: { weight: true } } },
    });
    const recoveries = await tx.termRecovery.findMany({
      where: { enrollmentId: { in: enrollmentIds }, subjectId, termId: term.id },
    });
    const closing = await tx.periodClosing.findUnique({
      where: { classGroupId_termId: { classGroupId, termId: term.id } },
    });
    return {
      group,
      subject,
      terms,
      term,
      closed: closing !== null,
      assessments,
      students: roster.map((student) => {
        const own = scores.filter((score) => score.enrollmentId === student.enrollmentId);
        const recovery = recoveries.find((item) => item.enrollmentId === student.enrollmentId);
        const average = termAverage(
          own.map((score) => ({ value: score.value, weight: score.assessment.weight })),
          recovery?.value,
        );
        return {
          enrollmentId: student.enrollmentId,
          name: student.name,
          scores: Object.fromEntries(
            own.map((score) => [score.assessmentId, score.value.toString()]),
          ),
          recovery: recovery?.value.toString() ?? "",
          average: average?.toFixed(1) ?? null,
        };
      }),
    };
  });
}

export async function createAssessment(actor: Actor, input: unknown) {
  const data = assessmentSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    const group = await requireTeaching(tx, actor, email, data.classGroupId, data.subjectId);
    const term = termOfDate(group.academicYear.terms, data.date);
    if (term.id !== data.termId) {
      throw new DomainError("outside_term", "A data não está dentro do período escolhido.");
    }
    await requireOpenTerm(tx, data.classGroupId, data.termId);
    const assessment = await tx.assessment.create({
      data: { ...data, tenantId: actor.tenantId },
    });
    await recordAction(tx, actor, "assessment.created", "Assessment", assessment.id);
  });
}

async function requireAssessment(
  tx: TenantTransaction,
  actor: Actor,
  email: string | null,
  assessmentId: string,
) {
  const assessment = await tx.assessment.findUnique({ where: { id: assessmentId } });
  if (!assessment) throw notFound();
  await requireTeaching(tx, actor, email, assessment.classGroupId, assessment.subjectId);
  await requireOpenTerm(tx, assessment.classGroupId, assessment.termId);
  return assessment;
}

export async function removeAssessment(actor: Actor, assessmentId: string) {
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    await requireAssessment(tx, actor, email, assessmentId);
    await tx.assessment.delete({ where: { id: assessmentId } });
    await recordAction(tx, actor, "assessment.removed", "Assessment", assessmentId);
  });
}

async function requireStudentOf(tx: TenantTransaction, classGroupId: string, enrollmentId: string) {
  const enrollment = await tx.enrollment.findFirst({
    where: { id: enrollmentId, classGroupId, status: "ACTIVE" },
  });
  if (!enrollment) throw new DomainError("unknown_student", "Este aluno não está na turma.");
  return enrollment;
}

export async function saveScore(actor: Actor, input: unknown) {
  const { assessmentId, enrollmentId, value } = scoreSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    const assessment = await requireAssessment(tx, actor, email, assessmentId);
    await requireStudentOf(tx, assessment.classGroupId, enrollmentId);
    if (value === "") {
      await tx.score.deleteMany({ where: { assessmentId, enrollmentId } });
    } else {
      await tx.score.upsert({
        where: { assessmentId_enrollmentId: { assessmentId, enrollmentId } },
        create: { tenantId: actor.tenantId, assessmentId, enrollmentId, value },
        update: { value },
      });
    }
    await recordAction(tx, actor, "score.saved", "Assessment", assessmentId, { enrollmentId });
  });
}

export async function saveRecovery(actor: Actor, classGroupId: string, input: unknown) {
  const { termId, subjectId, enrollmentId, value } = recoverySchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    await requireTeaching(tx, actor, email, classGroupId, subjectId);
    await requireOpenTerm(tx, classGroupId, termId);
    await requireStudentOf(tx, classGroupId, enrollmentId);
    const key = { enrollmentId_subjectId_termId: { enrollmentId, subjectId, termId } };
    if (value === "") {
      await tx.termRecovery.deleteMany({ where: { enrollmentId, subjectId, termId } });
    } else {
      await tx.termRecovery.upsert({
        where: key,
        create: { tenantId: actor.tenantId, enrollmentId, subjectId, termId, value },
        update: { value },
      });
    }
    await recordAction(tx, actor, "recovery.saved", "Enrollment", enrollmentId);
  });
}

/* Disciplinas da matriz da série da turma. */
function subjectsOf(
  tx: TenantTransaction,
  group: { academicYearId: string; gradeLevelId: string },
) {
  return tx.curriculum.findMany({
    where: { academicYearId: group.academicYearId, gradeLevelId: group.gradeLevelId },
    include: { subject: true },
    orderBy: { subject: { name: "asc" } },
  });
}

/*
 * Fecha o período da turma: exige nota de todos os alunos em todas as
 * avaliações aplicadas depois que entraram, e congela as médias.
 */
export async function closePeriod(actor: Actor, input: unknown) {
  authorize(actor, "period.close");
  const { classGroupId, termId } = periodSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "period.close", classGroupId);
    const term = await tx.term.findFirst({
      where: { id: termId, academicYearId: group.academicYearId },
    });
    if (!term) throw notFound();
    await requireOpenTerm(tx, classGroupId, termId);
    const subjects = await subjectsOf(tx, group);
    if (subjects.length === 0) {
      throw new DomainError("no_curriculum", "A série não tem disciplinas na matriz.");
    }
    const roster = await listActiveRoster(tx, classGroupId);
    const enrollmentIds = roster.map((student) => student.enrollmentId);
    const assessments = await tx.assessment.findMany({ where: { classGroupId, termId } });
    const scores = await tx.score.findMany({
      where: { enrollmentId: { in: enrollmentIds }, assessment: { termId } },
      include: { assessment: true },
    });
    const recoveries = await tx.termRecovery.findMany({
      where: { enrollmentId: { in: enrollmentIds }, termId },
    });
    const pending = new Set<string>();
    const results = [];
    for (const { subject } of subjects) {
      const own = assessments.filter((item) => item.subjectId === subject.id);
      if (own.length === 0) pending.add(subject.name);
      for (const student of roster) {
        const taken = scores.filter(
          (score) =>
            score.enrollmentId === student.enrollmentId &&
            score.assessment.subjectId === subject.id,
        );
        const missing = own.some(
          (item) =>
            item.date >= student.joinedOn && !taken.some((score) => score.assessmentId === item.id),
        );
        const average = termAverage(
          taken.map((score) => ({ value: score.value, weight: score.assessment.weight })),
          recoveries.find(
            (item) => item.enrollmentId === student.enrollmentId && item.subjectId === subject.id,
          )?.value,
        );
        if (missing || average === null) pending.add(subject.name);
        else {
          results.push({
            tenantId: actor.tenantId,
            termId,
            subjectId: subject.id,
            enrollmentId: student.enrollmentId,
            average,
          });
        }
      }
    }
    if (pending.size > 0) {
      throw new DomainError(
        "pending_scores",
        `Faltam avaliações ou notas em: ${[...pending].join(", ")}.`,
      );
    }
    await tx.periodClosing.create({
      data: { tenantId: actor.tenantId, classGroupId, termId },
    });
    await tx.termResult.deleteMany({ where: { termId, enrollmentId: { in: enrollmentIds } } });
    await tx.termResult.createMany({ data: results });
    await recordAction(tx, actor, "period.closed", "ClassGroup", classGroupId, { termId });
  });
}

export async function reopenPeriod(actor: Actor, input: unknown) {
  authorize(actor, "period.close");
  const { classGroupId, termId, reason } = reopenSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireClassGroup(tx, actor, "period.close", classGroupId);
    const { count } = await tx.periodClosing.deleteMany({ where: { classGroupId, termId } });
    if (count === 0) throw new DomainError("not_closed", "Este período não está fechado.");
    await tx.periodReopening.create({
      data: {
        tenantId: actor.tenantId,
        classGroupId,
        termId,
        reason,
        actorUserId: actor.userId,
      },
    });
    await recordAction(tx, actor, "period.reopened", "ClassGroup", classGroupId, { termId });
  });
}

/* Situação dos períodos da turma, para a tela de fechamento. */
export async function listPeriods(actor: Actor, classGroupId: string) {
  authorize(actor, "period.close");
  return withTenant(actor.tenantId, async (tx) => {
    const group = await requireClassGroup(tx, actor, "period.close", classGroupId);
    const terms = await tx.term.findMany({
      where: { academicYearId: group.academicYearId },
      orderBy: { number: "asc" },
      include: { closings: { where: { classGroupId } } },
    });
    const reopenings = await tx.periodReopening.findMany({
      where: { classGroupId },
      orderBy: { createdAt: "desc" },
    });
    return {
      group,
      terms: terms.map((term) => ({
        id: term.id,
        number: term.number,
        closed: term.closings.length > 0,
        reopenings: reopenings.filter((item) => item.termId === term.id),
      })),
    };
  });
}

/*
 * Boletim de uma matrícula. Só monta os dados: quem chama já conferiu o acesso.
 * As médias dos períodos abertos ficam vazias.
 */
export async function buildReportCard(tx: TenantTransaction, enrollmentId: string) {
  const enrollment = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      student: true,
      classGroup: {
        include: {
          gradeLevel: { include: { course: true } },
          academicYear: {
            include: { school: true, terms: { orderBy: { number: "asc" } } },
          },
        },
      },
    },
  });
  if (!enrollment) throw notFound();
  const { academicYear } = enrollment.classGroup;
  const subjects = await subjectsOf(tx, enrollment.classGroup);
  const results = await tx.termResult.findMany({ where: { enrollmentId } });
  const closings = await tx.periodClosing.findMany({
    where: { classGroupId: enrollment.classGroupId },
  });
  const exams = await tx.finalExam.findMany({ where: { enrollmentId } });
  const totals = (await countAttendance(tx, [enrollmentId])).get(enrollmentId);
  const attendance = attendancePercent(totals?.present ?? 0, totals?.total ?? 0);
  const closed = new Set(closings.map((item) => item.termId));
  return {
    enrollment,
    attendance: attendance?.toFixed(1) ?? null,
    subjects: subjects.map(({ subject, annualHours }) => {
      const terms = academicYear.terms.map((term) =>
        closed.has(term.id)
          ? (results.find((item) => item.termId === term.id && item.subjectId === subject.id)
              ?.average ?? null)
          : null,
      );
      const exam = exams.find((item) => item.subjectId === subject.id)?.value ?? null;
      const outcome = finalResult({
        terms,
        exam,
        attendance,
        passingAverage: academicYear.passingAverage,
        examPassingAverage: academicYear.examPassingAverage,
        minimumAttendance: academicYear.minimumAttendance,
      });
      return {
        id: subject.id,
        name: subject.name,
        annualHours,
        terms: terms.map((value) => value?.toFixed(1) ?? null),
        exam: exam?.toFixed(1) ?? null,
        annual: outcome.annual?.toFixed(1) ?? null,
        final: outcome.final?.toFixed(1) ?? null,
        status: outcome.status,
      };
    }),
  };
}

export type ReportCard = Awaited<ReturnType<typeof buildReportCard>>;

/* Secretaria, direção e admin veem o boletim das suas escolas. */
export async function getReportCard(actor: Actor, enrollmentId: string) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const card = await buildReportCard(tx, enrollmentId);
    authorizeSchool(actor, "reportCard.read", card.enrollment.classGroup.academicYear.schoolId);
    return card;
  });
}

/* O exame só existe para quem ficou abaixo da média com o ano fechado. */
export async function saveFinalExam(actor: Actor, input: unknown) {
  const { subjectId, enrollmentId, value } = examSchema.parse(input);
  const email = await getUserEmail(actor.userId);
  await withTenant(actor.tenantId, async (tx) => {
    const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment || enrollment.status !== "ACTIVE") throw notFound();
    await requireTeaching(tx, actor, email, enrollment.classGroupId, subjectId);
    if (value === "") {
      await tx.finalExam.deleteMany({ where: { enrollmentId, subjectId } });
    } else {
      const card = await buildReportCard(tx, enrollmentId);
      const subject = card.subjects.find((item) => item.id === subjectId);
      if (!subject?.annual || (subject.status !== "PENDING_EXAM" && !subject.exam)) {
        throw new DomainError("no_exam", "Este aluno não está em exame nesta disciplina.");
      }
      await tx.finalExam.upsert({
        where: { enrollmentId_subjectId: { enrollmentId, subjectId } },
        create: { tenantId: actor.tenantId, enrollmentId, subjectId, value },
        update: { value },
      });
    }
    await recordAction(tx, actor, "final_exam.saved", "Enrollment", enrollmentId);
  });
}

/* Alunos em exame numa disciplina da turma. */
export async function listExamCandidates(actor: Actor, classGroupId: string, subjectId: string) {
  const email = await getUserEmail(actor.userId);
  return withTenant(actor.tenantId, async (tx) => {
    await requireTeaching(tx, actor, email, classGroupId, subjectId);
    const candidates = [];
    for (const student of await listActiveRoster(tx, classGroupId)) {
      const card = await buildReportCard(tx, student.enrollmentId);
      const subject = card.subjects.find((item) => item.id === subjectId);
      if (subject && (subject.status === "PENDING_EXAM" || subject.exam)) {
        candidates.push({
          enrollmentId: student.enrollmentId,
          name: student.name,
          annual: subject.annual,
          exam: subject.exam ?? "",
        });
      }
    }
    return candidates;
  });
}
