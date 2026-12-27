import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { createActor, createSchoolRecord } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import { configureServices } from "../../../test/settings";
import { assignTeacher, createClassGroup, saveCurriculumItem } from "../academic/service";
import { getRoll, saveRoll } from "../attendance/service";
import { addGuardian, closeEnrollment, createStudent, enrollStudents } from "../enrollment/service";
import {
  confirmRead,
  getFamilyStudent,
  listMyAnnouncements,
  listMyStudents,
} from "../family/service";
import { createAcademicYear, saveTerms } from "../school/service";
import {
  closePeriod,
  createAssessment,
  getGradebook,
  getReportCard,
  reopenPeriod,
  saveFinalExam,
  saveScore,
} from "./service";
import { addOccurrence, getDashboard, listOccurrences, saveSlot } from "../pedagogy/service";
import { issueDocument, processBatch } from "../documents/service";
import { isValidNis } from "@/lib/fields";
import { getAttendanceReport, getVacancies } from "../reports/service";
import { sign } from "../finance/provider";
import {
  createContract,
  createFeePlan,
  getReconciliation,
  handlePaymentWebhook,
  listOverdue,
} from "../finance/service";

let adminA: Actor;
let manager: Actor;
let teacher: Actor;
let otherTeacher: Actor;
let classId: string;
let subjectId: string;
let termIds: string[];
const enrollments: string[] = [];

const dates = ["2027-02-01", "2027-05-03", "2027-08-02", "2027-10-04"];

async function createTeacherActor(tenantId: string, schoolId: string) {
  const actor = await createActor(tenantId, "TEACHER");
  const user = await admin.user.findUniqueOrThrow({ where: { id: actor.userId } });
  const record = await admin.teacher.create({
    data: {
      tenantId,
      name: "Docente",
      email: user.email,
      schools: { create: { schoolId } },
    },
  });
  return { actor, teacherId: record.id };
}

beforeAll(async () => {
  const tenantId = (await createTenant()).id;
  await configureServices(tenantId, "segredo-de-teste-com-32-caracteres!!");
  const schoolId = (await createSchoolRecord(tenantId)).id;
  adminA = await createActor(tenantId, "NETWORK_ADMIN");
  manager = await createActor(tenantId, "SCHOOL_MANAGEMENT", [schoolId]);
  const own = await createTeacherActor(tenantId, schoolId);
  teacher = own.actor;
  otherTeacher = (await createTeacherActor(tenantId, schoolId)).actor;

  const course = await admin.course.create({ data: { tenantId, name: "Fundamental" } });
  const grade = await admin.gradeLevel.create({
    data: { tenantId, courseId: course.id, name: "1º ano", position: 1 },
  });
  subjectId = (await admin.subject.create({ data: { tenantId, name: "Matemática" } })).id;
  const yearId = (
    await createAcademicYear(adminA, schoolId, { year: "2027", termScheme: "BIMESTER" })
  ).id;
  await saveTerms(adminA, yearId, {
    terms: [
      { startsOn: "2027-02-01", endsOn: "2027-04-30" },
      { startsOn: "2027-05-03", endsOn: "2027-07-09" },
      { startsOn: "2027-08-02", endsOn: "2027-09-30" },
      { startsOn: "2027-10-04", endsOn: "2027-12-17" },
    ],
  });
  termIds = (
    await admin.term.findMany({ where: { academicYearId: yearId }, orderBy: { number: "asc" } })
  ).map((term) => term.id);
  await saveCurriculumItem(adminA, yearId, {
    gradeLevelId: grade.id,
    subjectId,
    annualHours: 160,
  });
  await createClassGroup(adminA, {
    academicYearId: yearId,
    gradeLevelId: grade.id,
    name: "1º ano A",
    shift: "MORNING",
    capacity: 10,
  });
  classId = (await admin.classGroup.findFirstOrThrow({ where: { tenantId } })).id;
  await assignTeacher(adminA, classId, { subjectId, teacherId: own.teacherId });

  const studentIds = [];
  for (const name of ["Ana", "Bia"]) {
    const { id } = await createStudent(adminA, {
      schoolId,
      name: `${name} Teste`,
      birthDate: "2018-01-01",
    });
    studentIds.push(id);
  }
  await enrollStudents(adminA, { classGroupId: classId, studentIds, effectiveOn: "2027-02-01" });
  for (const studentId of studentIds) {
    enrollments.push((await admin.enrollment.findFirstOrThrow({ where: { studentId } })).id);
  }
});

const roll = (date: string, absentIds: string[], key?: string) => ({
  classGroupId: classId,
  subjectId,
  date,
  periods: 2,
  absentIds,
  key,
});

describe("chamada", () => {
  it("começa com todos presentes", async () => {
    const result = await getRoll(teacher, { classGroupId: classId, subjectId, date: "2027-02-01" });
    expect(result.students.map((student) => student.present)).toEqual([true, true]);
  });

  it("sincronizar duas vezes não duplica, e o envio repetido não desfaz a correção", async () => {
    const key = randomUUID();
    await saveRoll(teacher, roll("2027-02-02", [enrollments[1]!], key));
    await saveRoll(teacher, roll("2027-02-02", []));
    const replay = await saveRoll(teacher, roll("2027-02-02", [enrollments[1]!], key));
    expect(replay.duplicate).toBe(true);
    expect(await admin.lesson.count({ where: { classGroupId: classId } })).toBe(1);
    const records = await admin.attendanceRecord.findMany({
      where: { enrollmentId: enrollments[1] },
    });
    expect(records.map((record) => record.present)).toEqual([true]);
  });

  it("só o professor da turma ou a direção lançam", async () => {
    await expect(saveRoll(otherTeacher, roll("2027-02-03", []))).rejects.toThrow("atribuída");
    await expect(saveRoll(adminA, roll("2027-02-03", []))).rejects.toThrow("perfil");
    await expect(saveRoll(manager, roll("2027-02-03", []))).resolves.toBeDefined();
  });

  it("recusa data fora dos períodos", async () => {
    await expect(saveRoll(teacher, roll("2027-07-20", []))).rejects.toThrow("período letivo");
  });
});

describe("notas e fechamento", () => {
  async function addAssessment(index: number) {
    await createAssessment(teacher, {
      classGroupId: classId,
      subjectId,
      termId: termIds[index],
      name: "Prova",
      date: dates[index],
      weight: "1",
    });
    return (
      await admin.assessment.findFirstOrThrow({
        where: { classGroupId: classId, termId: termIds[index] },
      })
    ).id;
  }

  it("não fecha com nota faltando", async () => {
    const assessmentId = await addAssessment(0);
    await saveScore(teacher, { assessmentId, enrollmentId: enrollments[0], value: "8,5" });
    await expect(
      closePeriod(manager, { classGroupId: classId, termId: termIds[0] }),
    ).rejects.toThrow("Matemática");
    await saveScore(teacher, { assessmentId, enrollmentId: enrollments[1], value: "4" });
  });

  it("período fechado não aceita alteração sem reabertura", async () => {
    const period = { classGroupId: classId, termId: termIds[0] };
    await closePeriod(manager, period);
    await expect(saveRoll(teacher, roll("2027-02-04", []))).rejects.toThrow("fechado");
    const assessment = await admin.assessment.findFirstOrThrow({
      where: { classGroupId: classId, termId: termIds[0] },
    });
    const change = { assessmentId: assessment.id, enrollmentId: enrollments[0], value: "9" };
    await expect(saveScore(teacher, change)).rejects.toThrow("fechado");
    await expect(reopenPeriod(teacher, { ...period, reason: "Corrigir nota" })).rejects.toThrow();
    await expect(reopenPeriod(manager, { ...period, reason: "" })).rejects.toThrow();
    await reopenPeriod(manager, { ...period, reason: "Corrigir nota" });
    await saveScore(teacher, change);
    await closePeriod(manager, period);
    expect(await admin.periodReopening.count({ where: { classGroupId: classId } })).toBe(1);
  });

  it("fecha o ano, manda para exame e calcula o resultado", async () => {
    for (const index of [1, 2, 3]) {
      const assessmentId = await addAssessment(index);
      await saveScore(teacher, { assessmentId, enrollmentId: enrollments[0], value: "9" });
      await saveScore(teacher, { assessmentId, enrollmentId: enrollments[1], value: "5" });
      await closePeriod(manager, { classGroupId: classId, termId: termIds[index] });
    }
    const gradebook = await getGradebook(teacher, classId, subjectId, termIds[0]);
    expect(gradebook.students.map((student) => student.average)).toEqual(["9.0", "4.0"]);

    const passed = await getReportCard(adminA, enrollments[0]!);
    expect(passed.subjects[0]).toMatchObject({ annual: "9.0", status: "APPROVED" });
    const pending = await getReportCard(adminA, enrollments[1]!);
    expect(pending.subjects[0]).toMatchObject({ annual: "4.8", status: "PENDING_EXAM" });

    await saveFinalExam(teacher, { subjectId, enrollmentId: enrollments[1], value: "6" });
    const after = await getReportCard(adminA, enrollments[1]!);
    expect(after.subjects[0]).toMatchObject({ final: "5.4", status: "APPROVED" });
    await expect(
      saveFinalExam(teacher, { subjectId, enrollmentId: enrollments[0], value: "6" }),
    ).rejects.toThrow("exame");
  });

  it("aluno transferido sai da chamada a partir da data", async () => {
    await reopenPeriod(manager, {
      classGroupId: classId,
      termId: termIds[0],
      reason: "Conferir chamada",
    });
    await closeEnrollment(adminA, enrollments[1]!, {
      kind: "TRANSFERRED",
      effectiveOn: "2027-03-01",
      reason: "Mudança de cidade",
    });
    const count = async (date: string) =>
      (await getRoll(teacher, { classGroupId: classId, subjectId, date })).students.length;
    expect(await count("2027-02-26")).toBe(2);
    expect(await count("2027-03-01")).toBe(1);
  });
});

describe("documentos", () => {
  const isPdf = (content: Buffer) => content.subarray(0, 5).toString() === "%PDF-";

  it("emite boletim, declaração e histórico em PDF, só para quem pode", async () => {
    const studentId = (await admin.enrollment.findUniqueOrThrow({ where: { id: enrollments[0] } }))
      .studentId;
    for (const [kind, id] of [
      ["report-card", enrollments[0]],
      ["declaration", enrollments[0]],
      ["transcript", studentId],
    ]) {
      expect(isPdf((await issueDocument(adminA, kind, id)).content)).toBe(true);
    }
    await expect(issueDocument(teacher, "report-card", enrollments[0])).rejects.toThrow("perfil");
    await expect(issueDocument(adminA, "declaration", enrollments[1])).rejects.toThrow("ativa");
  });

  it("gera o lote da turma no armazenamento", async () => {
    const batch = await admin.documentBatch.create({
      data: {
        tenantId: adminA.tenantId,
        classGroupId: classId,
        requestedById: adminA.userId,
      },
    });
    await processBatch(adminA.tenantId, batch.id);
    const done = await admin.documentBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(done.status).toBe("DONE");
  });
});

describe("diário, horários e ocorrências", () => {
  it("aponta diário atrasado até haver conteúdo", async () => {
    await saveSlot(adminA, classId, { subjectId, weekday: 1, period: 1 });
    const lateDates = async () =>
      (await getDashboard(adminA, "2027-02-12")).find((item) => item.id === classId)!.late;
    expect((await lateDates()).map((item) => item.date)).toContain("2027-02-08");
    await saveRoll(teacher, {
      classGroupId: classId,
      subjectId,
      date: "2027-02-08",
      periods: 1,
      absentIds: [],
      content: "Frações",
    });
    expect((await lateDates()).map((item) => item.date)).not.toContain("2027-02-08");
  });

  it("registra ocorrência só para aluno das próprias turmas", async () => {
    const { studentId } = await admin.enrollment.findUniqueOrThrow({
      where: { id: enrollments[0] },
    });
    const input = {
      date: "2027-02-08",
      kind: "INCIDENT",
      description: "Saiu da sala sem avisar.",
      sharedWithFamily: "no",
    };
    await addOccurrence(teacher, studentId, input);
    await expect(addOccurrence(otherTeacher, studentId, input)).rejects.toThrow("turmas");
    expect((await listOccurrences(adminA, studentId)).items).toHaveLength(1);
  });
});

describe("portal da família", () => {
  it("mostra só os próprios alunos", async () => {
    const family = await createActor(adminA.tenantId, "FAMILY");
    const { email } = await admin.user.findUniqueOrThrow({ where: { id: family.userId } });
    const [mine, other] = await Promise.all(
      enrollments.map((id) => admin.enrollment.findUniqueOrThrow({ where: { id } })),
    );
    await addGuardian(adminA, mine!.studentId, {
      name: "Responsável",
      relationship: "MOTHER",
      email,
    });
    expect((await listMyStudents(family)).map((item) => item.id)).toEqual([mine!.studentId]);
    await expect(getFamilyStudent(family, other!.studentId)).rejects.toThrow("não encontrado");
    await expect(issueDocument(family, "report-card", other!.id)).rejects.toThrow("não encontrado");
    await expect(issueDocument(family, "declaration", mine!.id)).rejects.toThrow("perfil");
    expect((await issueDocument(family, "report-card", mine!.id)).content.length).toBeGreaterThan(
      0,
    );

    const group = await admin.classGroup.findUniqueOrThrow({
      where: { id: classId },
      include: { academicYear: true },
    });
    const announcement = await admin.announcement.create({
      data: {
        tenantId: adminA.tenantId,
        schoolId: group.academicYear.schoolId,
        title: "Reunião",
        body: "Sexta às 18h.",
        authorUserId: adminA.userId,
      },
    });
    await confirmRead(family, announcement.id);
    expect((await listMyAnnouncements(family)).map((item) => item.read)).toEqual([true]);
    const stranger = await createActor(adminA.tenantId, "FAMILY");
    expect(await listMyAnnouncements(stranger)).toEqual([]);
    await expect(confirmRead(stranger, announcement.id)).rejects.toThrow("não encontrado");
  });
});

describe("financeiro", () => {
  const secret = "segredo-de-teste-com-32-caracteres!!";

  it("gera mensalidades, dá baixa uma vez só e concilia o mês", async () => {
    const { studentId } = await admin.enrollment.findUniqueOrThrow({
      where: { id: enrollments[0] },
    });
    const student = await admin.student.findUniqueOrThrow({ where: { id: studentId } });
    const plan = await createFeePlan(adminA, {
      schoolId: student.schoolId,
      name: "Integral",
      amount: "1.000,00",
      installments: "3",
      dueDay: "10",
      finePercent: "2",
      interestPercent: "1",
    });
    const contract = {
      planId: plan.id,
      year: "2027",
      firstMonth: "2",
      discountPercent: "10",
      discountReason: "Irmãos",
    };
    await createContract(adminA, studentId, contract);
    await expect(createContract(adminA, studentId, contract)).rejects.toThrow("contrato ativo");
    await expect(createContract(teacher, studentId, contract)).rejects.toThrow("perfil");

    const invoices = await admin.invoice.findMany({
      where: { contract: { studentId } },
      orderBy: { number: "asc" },
    });
    expect(invoices.map((item) => item.amount.toFixed(2))).toEqual(["900.00", "900.00", "900.00"]);

    const body = JSON.stringify({
      eventId: "evt-1",
      tenantId: adminA.tenantId,
      chargeId: invoices[0]!.chargeId,
      amount: "900.00",
      paidAt: "2027-02-10T15:00:00.000Z",
    });
    await expect(handlePaymentWebhook(body, sign(body, "outro"))).rejects.toThrow("Assinatura");
    expect(await handlePaymentWebhook(body, sign(body, secret))).toBe("paid");
    expect(await handlePaymentWebhook(body, sign(body, secret))).toBe("duplicate");

    const report = await getReconciliation(adminA, "2027-02");
    expect([report.billed, report.received]).toEqual(["900.00", "900.00"]);
    const overdue = await listOverdue(adminA, "2027-03-25");
    /* 900 + 18 de multa + 900 × 1% × 15/30 = 922,50. */
    expect(overdue.map((item) => item.total)).toEqual(["922.50"]);
  });
});

describe("rede pública", () => {
  it("soma as vagas e lista a frequência do mês de quem tem NIS", async () => {
    const { studentId } = await admin.enrollment.findUniqueOrThrow({
      where: { id: enrollments[0] },
    });
    await admin.student.update({ where: { id: studentId }, data: { nis: "12345678900" } });
    const [school] = await getVacancies(adminA, 2027);
    expect(school!.free).toBe(school!.capacity - school!.enrolled);
    const { rows } = await getAttendanceReport(adminA, "2027-02");
    expect(rows.map((row) => [row.nis, row.minimum])).toEqual([["12345678900", 75]]);
    await expect(getAttendanceReport(teacher, "2027-02")).rejects.toThrow("perfil");
    expect(isValidNis("123.45678.90-0")).toBe(true);
    expect(isValidNis("12345678901")).toBe(false);
  });
});
