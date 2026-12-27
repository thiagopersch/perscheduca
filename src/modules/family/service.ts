import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, authorizeSchool, schoolScope, type Actor } from "@/lib/authorization";
import { sendAnnouncementEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { DomainError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { sendPush } from "@/lib/push";
import { getQueue } from "@/lib/queue";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { requireActiveSchool } from "@/modules/school/service";
import { buildReportCard, type ReportCard } from "@/modules/assessment/service";
import { enrollStudents } from "@/modules/enrollment/service";
import { findUserIdsByEmails, getUserEmail } from "@/modules/identity/service";
import { announcementSchema, approvalSchema, subscriptionSchema } from "./schemas";
import { getPushConfig } from "@/modules/settings/service";

export const NOTIFY_QUEUE = "announcement-notify";

const notFound = () => new DomainError("not_found", "Registro não encontrado.");

/* ---------- Quem é da família ---------- */

/* O acesso é pelo e-mail do cadastro (responsável ou aluno), comprovado pelo convite. */
async function familyEmail(actor: Actor) {
  authorize(actor, "family.portal");
  const email = await getUserEmail(actor.userId);
  if (!email) throw notFound();
  return email;
}

const same = (email: string) => ({ equals: email, mode: "insensitive" as const });

const ownStudents = (email: string) => ({
  OR: [{ email: same(email) }, { guardians: { some: { guardian: { email: same(email) } } } }],
});

async function requireOwnStudent(tx: TenantTransaction, email: string, studentId: string) {
  const student = await tx.student.findFirst({
    where: { id: studentId, ...ownStudents(email) },
    include: {
      guardians: { where: { guardian: { email: same(email) } } },
      enrollments: {
        where: { status: { not: "CANCELLED" } },
        include: { classGroup: { include: { academicYear: true, gradeLevel: true } } },
        orderBy: { year: "desc" },
      },
    },
  });
  if (!student) throw notFound();
  return { ...student, isGuardian: student.guardians.length > 0 };
}

export async function listMyStudents(actor: Actor) {
  const email = await familyEmail(actor);
  return withTenant(actor.tenantId, async (tx) => {
    const found = await tx.student.findMany({
      where: ownStudents(email),
      select: { id: true },
      orderBy: { name: "asc" },
    });
    const students = [];
    for (const { id } of found) {
      const student = await requireOwnStudent(tx, email, id);
      const current = student.enrollments.find((item) => item.status === "ACTIVE");
      students.push({
        id,
        name: student.name,
        className: current?.classGroup.name ?? null,
        reenrollment: student.isGuardian ? await reenrollmentState(tx, student) : null,
      });
    }
    return students;
  });
}

export async function getFamilyStudent(actor: Actor, studentId: string) {
  const email = await familyEmail(actor);
  return withTenant(actor.tenantId, async (tx) => {
    const student = await requireOwnStudent(tx, email, studentId);
    const cards: ReportCard[] = [];
    for (const { id } of student.enrollments) cards.push(await buildReportCard(tx, id));
    const occurrences = await tx.occurrence.findMany({
      where: { studentId, sharedWithFamily: true },
      orderBy: { date: "desc" },
    });
    return { name: student.name, isGuardian: student.isGuardian, cards, occurrences };
  });
}

export async function getFamilyReportCard(actor: Actor, enrollmentId: string) {
  const email = await familyEmail(actor);
  return withTenant(actor.tenantId, async (tx) => {
    const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment) throw notFound();
    await requireOwnStudent(tx, email, enrollment.studentId);
    return buildReportCard(tx, enrollmentId);
  });
}

/* ---------- Comunicados ---------- */

async function audienceFilter(tx: TenantTransaction, email: string) {
  const enrollments = await tx.enrollment.findMany({
    where: { status: "ACTIVE", student: ownStudents(email) },
    select: { classGroupId: true, classGroup: { select: { academicYear: true } } },
  });
  return enrollments.flatMap(({ classGroupId, classGroup }) => [
    { schoolId: classGroup.academicYear.schoolId, classGroupId: null },
    { classGroupId },
  ]);
}

export async function listMyAnnouncements(actor: Actor) {
  const email = await familyEmail(actor);
  return withTenant(actor.tenantId, async (tx) => {
    const audience = await audienceFilter(tx, email);
    if (audience.length === 0) return [];
    const found = await tx.announcement.findMany({
      where: { OR: audience },
      include: { reads: { where: { userId: actor.userId } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return found.map(({ reads, ...item }) => ({ ...item, read: reads.length > 0 }));
  });
}

export async function confirmRead(actor: Actor, announcementId: string) {
  const email = await familyEmail(actor);
  await withTenant(actor.tenantId, async (tx) => {
    const audience = await audienceFilter(tx, email);
    const visible =
      audience.length > 0 &&
      (await tx.announcement.findFirst({ where: { id: announcementId, OR: audience } }));
    if (!visible) throw notFound();
    await tx.announcementRead.upsert({
      where: { announcementId_userId: { announcementId, userId: actor.userId } },
      create: { tenantId: actor.tenantId, announcementId, userId: actor.userId },
      update: {},
    });
  });
}

export async function listAnnouncements(actor: Actor) {
  authorize(actor, "announcement.write");
  return withTenant(actor.tenantId, async (tx) => {
    const schools = await tx.school.findMany({
      where: { id: schoolScope(actor), archivedAt: null },
      orderBy: { name: "asc" },
    });
    const classes = await tx.classGroup.findMany({
      where: {
        archivedAt: null,
        academicYear: { schoolId: schoolScope(actor), year: { gte: new Date().getFullYear() } },
      },
      include: { academicYear: { include: { school: true } } },
      orderBy: { name: "asc" },
    });
    const announcements = await tx.announcement.findMany({
      where: { schoolId: schoolScope(actor) },
      include: { classGroup: true, school: true, _count: { select: { reads: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return { schools, classes, announcements };
  });
}

export async function createAnnouncement(actor: Actor, input: unknown) {
  authorize(actor, "announcement.write");
  const { target, title, body } = announcementSchema.parse(input);
  const [kind, id = ""] = target.split(":");
  const announcement = await withTenant(actor.tenantId, async (tx) => {
    let schoolId = id;
    let classGroupId: string | null = null;
    if (kind === "class") {
      const group = await tx.classGroup.findUnique({
        where: { id },
        include: { academicYear: true },
      });
      if (!group) throw notFound();
      schoolId = group.academicYear.schoolId;
      classGroupId = group.id;
    } else if (!(await tx.school.findUnique({ where: { id } }))) {
      throw notFound();
    }
    authorizeSchool(actor, "announcement.write", schoolId);
    await requireActiveSchool(tx, schoolId);
    const created = await tx.announcement.create({
      data: {
        tenantId: actor.tenantId,
        schoolId,
        classGroupId,
        title,
        body,
        authorUserId: actor.userId,
      },
    });
    await recordAction(tx, actor, "announcement.created", "Announcement", created.id);
    return created;
  });
  /* O comunicado vale mesmo que o aviso não possa ser enviado agora. */
  try {
    const queue = await getQueue();
    await queue.createQueue(NOTIFY_QUEUE);
    await queue.send(NOTIFY_QUEUE, { tenantId: actor.tenantId, announcementId: announcement.id });
  } catch (error) {
    logger.error("announcement.notify_not_queued", describeError(error));
  }
  return announcement.id;
}

/* E-mail e push sem o texto do comunicado: a leitura é dentro do sistema. */
export async function notifyAnnouncement(tenantId: string, announcementId: string) {
  const { emails, tenantName } = await withTenant(tenantId, async (tx) => {
    const announcement = await tx.announcement.findUniqueOrThrow({
      where: { id: announcementId },
      include: { school: true },
    });
    const students = await tx.student.findMany({
      where: {
        enrollments: {
          some: {
            status: "ACTIVE",
            ...(announcement.classGroupId
              ? { classGroupId: announcement.classGroupId }
              : { classGroup: { academicYear: { schoolId: announcement.schoolId } } }),
          },
        },
      },
      include: { guardians: { include: { guardian: true } } },
    });
    const all = students.flatMap((student) => [
      student.email,
      ...student.guardians.map((link) => link.guardian.email),
    ]);
    return {
      emails: [...new Set(all.flatMap((email) => (email ? [email.toLowerCase()] : [])))],
      tenantName: announcement.school.name,
    };
  });
  const url = `${env().BETTER_AUTH_URL}/familia`;
  for (const to of emails) {
    await sendAnnouncementEmail({ tenantId, to, schoolName: tenantName, url }).catch(
      (error: unknown) => logger.error("announcement.email_failed", describeError(error)),
    );
  }
  const push = await getPushConfig(tenantId);
  if (!push) return;
  const userIds = await findUserIdsByEmails(emails);
  const subscriptions = await withTenant(tenantId, (tx) =>
    tx.pushSubscription.findMany({ where: { userId: { in: userIds } } }),
  );
  for (const subscription of subscriptions) {
    const result = await sendPush(push, subscription, {
      title: `Novo comunicado de ${tenantName}`,
      url: "/familia",
    });
    if (result === "gone") {
      await withTenant(tenantId, (tx) =>
        tx.pushSubscription.deleteMany({ where: { endpoint: subscription.endpoint } }),
      );
    }
  }
}

export async function saveSubscription(actor: Actor, input: unknown) {
  authorize(actor, "family.portal");
  const { endpoint, keys } = subscriptionSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const data = { userId: actor.userId, p256dh: keys.p256dh, auth: keys.auth };
    await tx.pushSubscription.upsert({
      where: { tenantId_endpoint: { tenantId: actor.tenantId, endpoint } },
      create: { tenantId: actor.tenantId, endpoint, ...data },
      update: data,
    });
  });
}

/* ---------- Rematrícula: o responsável pede, a secretaria aprova ---------- */

async function reenrollmentState(
  tx: TenantTransaction,
  student: Awaited<ReturnType<typeof requireOwnStudent>>,
) {
  const current = student.enrollments.find((item) => item.status === "ACTIVE");
  if (!current) return null;
  const year = current.year + 1;
  const open = await tx.academicYear.findFirst({ where: { schoolId: student.schoolId, year } });
  if (!open) return null;
  if (student.enrollments.some((item) => item.year === year)) return null;
  const request = await tx.reenrollmentRequest.findUnique({
    where: { studentId_year: { studentId: student.id, year } },
  });
  return { year, status: request?.status ?? null };
}

export async function requestReenrollment(actor: Actor, studentId: string) {
  const email = await familyEmail(actor);
  await withTenant(actor.tenantId, async (tx) => {
    const student = await requireOwnStudent(tx, email, studentId);
    const state = student.isGuardian ? await reenrollmentState(tx, student) : null;
    if (!state) {
      throw new DomainError("unavailable", "A rematrícula não está disponível para este aluno.");
    }
    if (state.status && state.status !== "REJECTED") {
      throw new DomainError("duplicate", "A rematrícula deste ano já foi pedida.");
    }
    const request = await tx.reenrollmentRequest.upsert({
      where: { studentId_year: { studentId, year: state.year } },
      create: {
        tenantId: actor.tenantId,
        studentId,
        year: state.year,
        requestedById: actor.userId,
      },
      update: { status: "PENDING", requestedById: actor.userId },
    });
    await recordAction(tx, actor, "reenrollment.requested", "ReenrollmentRequest", request.id);
  });
}

export async function listReenrollments(actor: Actor) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    const requests = await tx.reenrollmentRequest.findMany({
      where: { status: "PENDING", student: { schoolId: schoolScope(actor) } },
      include: { student: true },
      orderBy: { createdAt: "asc" },
    });
    const items = [];
    for (const request of requests) {
      const classes = await tx.classGroup.findMany({
        where: {
          archivedAt: null,
          academicYear: { schoolId: request.student.schoolId, year: request.year },
        },
        orderBy: { name: "asc" },
      });
      items.push({ ...request, classes });
    }
    return items;
  });
}

async function requirePending(tx: TenantTransaction, actor: Actor, requestId: string) {
  const request = await tx.reenrollmentRequest.findUnique({
    where: { id: requestId },
    include: { student: true },
  });
  if (!request || request.status !== "PENDING") throw notFound();
  authorizeSchool(actor, "enrollment.manage", request.student.schoolId);
  return request;
}

export async function approveReenrollment(actor: Actor, requestId: string, input: unknown) {
  authorize(actor, "enrollment.manage");
  const { classGroupId } = approvalSchema.parse(input);
  const request = await withTenant(actor.tenantId, async (tx) => {
    const found = await requirePending(tx, actor, requestId);
    const group = await tx.classGroup.findUnique({
      where: { id: classGroupId },
      include: { academicYear: true },
    });
    if (
      !group ||
      group.academicYear.year !== found.year ||
      group.academicYear.schoolId !== found.student.schoolId
    ) {
      throw new DomainError("invalid_class", `Escolha uma turma de ${found.year} desta escola.`);
    }
    return found;
  });
  /* A matrícula segue as regras de sempre (vaga, data, duplicidade). */
  await enrollStudents(actor, {
    ...(input as Record<string, unknown>),
    classGroupId,
    studentIds: [request.studentId],
  });
  await setRequestStatus(actor, requestId, "APPROVED");
}

export async function rejectReenrollment(actor: Actor, requestId: string) {
  authorize(actor, "enrollment.manage");
  await withTenant(actor.tenantId, (tx) => requirePending(tx, actor, requestId));
  await setRequestStatus(actor, requestId, "REJECTED");
}

function setRequestStatus(actor: Actor, requestId: string, status: "APPROVED" | "REJECTED") {
  return withTenant(actor.tenantId, async (tx) => {
    await tx.reenrollmentRequest.update({ where: { id: requestId }, data: { status } });
    await recordAction(
      tx,
      actor,
      `reenrollment.${status.toLowerCase()}`,
      "ReenrollmentRequest",
      requestId,
    );
  });
}
