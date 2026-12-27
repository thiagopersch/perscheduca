import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { getDb } from "@/lib/db";
import { removeStudent } from "@/modules/enrollment/service";
import { admin, createTenant, createUser } from "../../../test/database";
import {
  anonymizeStudent,
  ANONYMIZED_NAME,
  exportStudentData,
  listConsents,
  recordConsent,
} from "./service";

let actor: Actor;
let secretary: Actor;
let schoolId: string;
let classGroupId: string;

beforeAll(async () => {
  const tenant = await createTenant();
  const { user, membership } = await createUser(tenant.id, "NETWORK_ADMIN");
  actor = {
    userId: user.id,
    membershipId: membership.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    role: "NETWORK_ADMIN",
    schoolIds: "all",
  };
  const tenantId = tenant.id;
  const school = await admin.school.create({ data: { tenantId, name: randomUUID() } });
  schoolId = school.id;
  secretary = { ...actor, role: "SECRETARY", schoolIds: [schoolId] };
  const year = await admin.academicYear.create({
    data: { tenantId, schoolId, year: 2025, termScheme: "BIMESTER" },
  });
  const course = await admin.course.create({ data: { tenantId, name: randomUUID() } });
  const grade = await admin.gradeLevel.create({
    data: { tenantId, courseId: course.id, name: "1º ano", position: 1 },
  });
  const group = await admin.classGroup.create({
    data: {
      tenantId,
      academicYearId: year.id,
      gradeLevelId: grade.id,
      name: "1A",
      shift: "MORNING",
      capacity: 30,
    },
  });
  classGroupId = group.id;
});

afterAll(async () => {
  await admin.$disconnect();
  await getDb().$disconnect();
});

async function createStudent() {
  const tenantId = actor.tenantId;
  const student = await admin.student.create({
    data: {
      tenantId,
      schoolId,
      name: "Aluna de Teste",
      birthDate: new Date("2015-03-02"),
      code: randomUUID(),
      email: "aluna@exemplo.test",
    },
  });
  const guardian = await admin.guardian.create({
    data: { tenantId, name: "Responsável de Teste", phone: "11999990000" },
  });
  await admin.studentGuardian.create({
    data: { tenantId, studentId: student.id, guardianId: guardian.id, relationship: "MOTHER" },
  });
  return { id: student.id, guardianId: guardian.id };
}

async function enrolled() {
  const student = await createStudent();
  await admin.enrollment.create({
    data: {
      tenantId: actor.tenantId,
      studentId: student.id,
      classGroupId,
      year: 2025,
      status: "CANCELLED",
      startedOn: new Date("2025-02-03"),
      endedOn: new Date("2025-03-03"),
    },
  });
  return student;
}

describe("LGPD", () => {
  it("vale o consentimento mais recente, e a exportação traz o que há do aluno", async () => {
    const student = await createStudent();
    const answer = { guardianId: student.guardianId, purpose: "IMAGE" };
    await recordConsent(secretary, student.id, { ...answer, granted: "yes" });
    await recordConsent(secretary, student.id, { ...answer, granted: "no" });

    const consents = await listConsents(secretary, student.id);
    expect(consents).toHaveLength(1);
    expect(consents[0]?.granted).toBe(false);

    await expect(exportStudentData(secretary, student.id)).rejects.toThrow("não permite");
    const data = await exportStudentData(actor, student.id);
    expect(data.consents).toHaveLength(2);
    expect(data.guardians[0]?.guardian.phone).toBe("11999990000");
  });

  it("anonimiza por inteiro quem nunca teve matrícula", async () => {
    const student = await createStudent();
    await expect(anonymizeStudent(secretary, student.id)).rejects.toThrow("não permite");

    expect(await anonymizeStudent(actor, student.id)).toBe("full");

    const after = await admin.student.findUniqueOrThrow({ where: { id: student.id } });
    expect(after).toMatchObject({ name: ANONYMIZED_NAME, code: null, email: null });
    expect(await admin.guardian.count({ where: { id: student.guardianId } })).toBe(0);
  });

  it("com histórico, tira só o contato", async () => {
    const student = await enrolled();

    expect(await anonymizeStudent(actor, student.id)).toBe("contacts");

    const after = await admin.student.findUniqueOrThrow({ where: { id: student.id } });
    expect(after).toMatchObject({ name: "Aluna de Teste", email: null, anonymizedAt: null });
    expect(await admin.guardian.count({ where: { id: student.guardianId } })).toBe(0);
  });

  it("excluir inativa quem tem histórico e apaga quem não tem", async () => {
    const withHistory = await enrolled();
    const unused = await createStudent();

    expect(await removeStudent(actor, withHistory.id)).toBe("archived");
    expect(await removeStudent(actor, unused.id)).toBe("deleted");
    expect(await admin.student.count({ where: { id: unused.id } })).toBe(0);
  });
});
