import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { getDb } from "@/lib/db";
import { admin, createTenant, createUser } from "../../../test/database";
import { removeClassGroup, removeSubject, restoreCatalogItem } from "./records";
import { getCatalog } from "./service";

async function createActor(): Promise<Actor> {
  const tenant = await createTenant();
  const { user, membership } = await createUser(tenant.id, "NETWORK_ADMIN");
  return {
    userId: user.id,
    membershipId: membership.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    role: "NETWORK_ADMIN",
    schoolIds: "all",
  };
}

let actor: Actor;
let other: Actor;

beforeAll(async () => {
  actor = await createActor();
  other = await createActor();
});

afterAll(async () => {
  await admin.$disconnect();
  await getDb().$disconnect();
});

async function createClass() {
  const tenantId = actor.tenantId;
  const school = await admin.school.create({ data: { tenantId, name: randomUUID() } });
  const year = await admin.academicYear.create({
    data: { tenantId, schoolId: school.id, year: 2026, termScheme: "BIMESTER" },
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
  return { school, year, grade, group };
}

const createSubject = () =>
  admin.subject.create({ data: { tenantId: actor.tenantId, name: randomUUID() } });

describe("excluir ou inativar", () => {
  it("apaga a disciplina sem uso e inativa a que está na matriz", async () => {
    const { year, grade } = await createClass();
    const unused = await createSubject();
    const used = await createSubject();
    await admin.curriculum.create({
      data: {
        tenantId: actor.tenantId,
        academicYearId: year.id,
        gradeLevelId: grade.id,
        subjectId: used.id,
        annualHours: 80,
      },
    });

    expect(await removeSubject(actor, unused.id)).toBe("deleted");
    expect(await removeSubject(actor, used.id)).toBe("archived");
    expect((await getCatalog(actor)).subjects.map((item) => item.id)).not.toContain(used.id);

    await restoreCatalogItem(actor, "subject", used.id);
    expect((await getCatalog(actor)).subjects.map((item) => item.id)).toContain(used.id);
  });

  it("não remove turma com matrícula ativa nem turma de outra rede", async () => {
    const { school, group } = await createClass();
    const tenantId = actor.tenantId;
    const student = await admin.student.create({
      data: { tenantId, schoolId: school.id, name: "Aluno", birthDate: new Date("2018-01-01") },
    });
    await admin.enrollment.create({
      data: {
        tenantId,
        studentId: student.id,
        classGroupId: group.id,
        year: 2026,
        startedOn: new Date("2026-02-02"),
      },
    });

    await expect(removeClassGroup(actor, group.id)).rejects.toThrow("matriculados");
    await expect(removeClassGroup(other, group.id)).rejects.toThrow("não encontrado");
  });
});
