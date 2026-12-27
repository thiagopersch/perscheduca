import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { can, type Permission } from "@/modules/identity/permissions";
import { countSchoolDays, findTermProblem, TERM_COUNT } from "./calendar";
import {
  academicYearSchema,
  calendarDaySchema,
  schoolSchema,
  termsSchema,
  assessmentRulesSchema,
} from "./schemas";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

export async function listSchools(actor: Actor) {
  if (!can(actor.role, "school.configure")) authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, (tx) =>
    tx.school.findMany({
      where: { id: schoolScope(actor), archivedAt: null },
      orderBy: { name: "asc" },
    }),
  );
}

export async function listArchivedSchools(actor: Actor) {
  authorize(actor, "school.create");
  return withTenant(actor.tenantId, (tx) =>
    tx.school.findMany({ where: { archivedAt: { not: null } }, orderBy: { name: "asc" } }),
  );
}

/* Sem nenhum registro, exclui; com histórico, só inativa. */
export async function removeSchool(actor: Actor, schoolId: string) {
  authorize(actor, "school.create");
  return withTenant(actor.tenantId, async (tx) => {
    const where = { schoolId };
    let used = await tx.academicYear.count({ where });
    used += await tx.student.count({ where });
    used += await tx.teacherSchool.count({ where });
    used += await tx.membershipSchool.count({ where });
    used += await tx.invitationSchool.count({ where });
    used += await tx.announcement.count({ where });
    used += await tx.feePlan.count({ where });
    used += await tx.room.count({ where });
    if (used) {
      await tx.school.update({ where: { id: schoolId }, data: { archivedAt: new Date() } });
    } else await tx.school.delete({ where: { id: schoolId } });
    const outcome = used ? ("archived" as const) : ("deleted" as const);
    await recordAction(tx, actor, `school.${outcome}`, "School", schoolId);
    return outcome;
  });
}

export async function restoreSchool(actor: Actor, schoolId: string) {
  authorize(actor, "school.create");
  await withTenant(actor.tenantId, async (tx) => {
    await tx.school.update({ where: { id: schoolId }, data: { archivedAt: null } });
    await recordAction(tx, actor, "school.restored", "School", schoolId);
  });
}

export async function getSchool(actor: Actor, schoolId: string) {
  authorizeSchool(actor, "school.configure", schoolId);
  return withTenant(actor.tenantId, (tx) =>
    tx.school.findUnique({
      where: { id: schoolId },
      include: { years: { orderBy: { year: "desc" } } },
    }),
  );
}

/* Escola inativa não recebe cadastro novo. */
export async function requireActiveSchool(tx: TenantTransaction, schoolId: string) {
  if (!(await tx.school.count({ where: { id: schoolId, archivedAt: null } }))) {
    throw new DomainError("archived", "A escola está inativa ou não foi encontrada.");
  }
}

export async function createSchool(actor: Actor, input: unknown) {
  authorize(actor, "school.create");
  const data = schoolSchema.parse(input);
  return withTenant(actor.tenantId, async (tx) => {
    const school = await tx.school.create({ data: { ...data, tenantId: actor.tenantId } });
    await recordAction(tx, actor, "school.created", "School", school.id);
    return school;
  });
}

export async function updateSchool(actor: Actor, schoolId: string, input: unknown) {
  authorizeSchool(actor, "school.configure", schoolId);
  const data = schoolSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await tx.school.update({ where: { id: schoolId }, data });
    await recordAction(tx, actor, "school.updated", "School", schoolId);
  });
}

export async function createAcademicYear(actor: Actor, schoolId: string, input: unknown) {
  authorizeSchool(actor, "school.configure", schoolId);
  const data = academicYearSchema.parse(input);
  return withTenant(actor.tenantId, async (tx) => {
    await requireActiveSchool(tx, schoolId);
    const year = await tx.academicYear.create({
      data: { ...data, schoolId, tenantId: actor.tenantId },
    });
    await recordAction(tx, actor, "academic_year.created", "AcademicYear", year.id);
    return year;
  });
}

/*
 * Carrega o ano letivo e confere o acesso à escola dele. Usado também pelo
 * módulo academic (matriz curricular).
 */
export async function requireAcademicYear(
  tx: TenantTransaction,
  actor: Actor,
  permission: Permission,
  yearId: string,
) {
  const year = await tx.academicYear.findUnique({
    where: { id: yearId },
    include: { school: true },
  });
  if (!year) throw notFound();
  authorizeSchool(actor, permission, year.schoolId);
  return year;
}

export async function listAcademicYears(actor: Actor) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, (tx) =>
    tx.academicYear.findMany({
      where: { schoolId: schoolScope(actor) },
      include: { school: true },
      orderBy: [{ year: "desc" }, { school: { name: "asc" } }],
    }),
  );
}

export async function getAcademicYear(actor: Actor, yearId: string) {
  authorize(actor, "school.configure");
  return withTenant(actor.tenantId, async (tx) => {
    const year = await requireAcademicYear(tx, actor, "school.configure", yearId);
    const terms = await tx.term.findMany({
      where: { academicYearId: yearId },
      orderBy: { number: "asc" },
    });
    const days = await tx.calendarDay.findMany({
      where: { academicYearId: yearId },
      orderBy: { date: "asc" },
    });
    return {
      ...year,
      terms,
      days,
      termCount: TERM_COUNT[year.termScheme],
      schoolDays: countSchoolDays(terms, days),
    };
  });
}

export async function saveTerms(actor: Actor, yearId: string, input: unknown) {
  authorize(actor, "school.configure");
  const { terms } = termsSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const year = await requireAcademicYear(tx, actor, "school.configure", yearId);
    const expected = TERM_COUNT[year.termScheme];
    if (terms.length !== expected) {
      throw new DomainError("invalid_terms", `Informe os ${expected} períodos.`);
    }
    const problem = findTermProblem(terms, year.year);
    if (problem) throw new DomainError("invalid_terms", problem);

    for (const [index, term] of terms.entries()) {
      const number = index + 1;
      await tx.term.upsert({
        where: { academicYearId_number: { academicYearId: yearId, number } },
        create: { ...term, number, academicYearId: yearId, tenantId: actor.tenantId },
        update: term,
      });
    }
    await recordAction(tx, actor, "terms.saved", "AcademicYear", yearId);
  });
}

export async function addCalendarDay(actor: Actor, yearId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = calendarDaySchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const year = await requireAcademicYear(tx, actor, "school.configure", yearId);
    if (data.date.getUTCFullYear() !== year.year) {
      throw new DomainError("invalid_date", `A data precisa estar dentro de ${year.year}.`);
    }
    const day = await tx.calendarDay.create({
      data: { ...data, academicYearId: yearId, tenantId: actor.tenantId },
    });
    await recordAction(tx, actor, "calendar_day.created", "CalendarDay", day.id);
  });
}

export async function removeCalendarDay(actor: Actor, dayId: string) {
  authorize(actor, "school.configure");
  await withTenant(actor.tenantId, async (tx) => {
    const day = await tx.calendarDay.findUnique({ where: { id: dayId } });
    if (!day) throw notFound();
    await requireAcademicYear(tx, actor, "school.configure", day.academicYearId);
    await tx.calendarDay.delete({ where: { id: dayId } });
    await recordAction(tx, actor, "calendar_day.removed", "CalendarDay", dayId);
  });
}

/* Média mínima, frequência mínima e média do exame valem por ano letivo. */
export async function saveAssessmentRules(actor: Actor, yearId: string, input: unknown) {
  authorize(actor, "school.configure");
  const data = assessmentRulesSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    await requireAcademicYear(tx, actor, "school.configure", yearId);
    await tx.academicYear.update({ where: { id: yearId }, data });
    await recordAction(tx, actor, "academic_year.rules_updated", "AcademicYear", yearId);
  });
}
