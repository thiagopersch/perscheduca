/*
 * Cria uma rede fictícia para o teste ponta a ponta e imprime o id da turma.
 * Roda com tsx, fora do carregador do Playwright.
 */
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type Role } from "../src/generated/prisma/client";
import { localServices } from "../scripts/local-services";

const day = (value: string) => new Date(`${value}T00:00:00Z`);

async function main() {
  const { E2E_RUN: run, E2E_PASSWORD: password, MIGRATION_DATABASE_URL } = process.env;
  if (!run || !password) throw new Error("Defina E2E_RUN e E2E_PASSWORD.");
  const email = (name: string) => `${name}-${run}@e2e.test`;
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: MIGRATION_DATABASE_URL }),
  });
  const tenantId = (await db.tenant.create({ data: { name: `Rede E2E ${run}` } })).id;
  await db.networkSettings.create({ data: { tenantId, ...localServices(tenantId) } });
  const school = await db.school.create({ data: { tenantId, name: "Escola E2E" } });

  async function createUser(name: string, role: Role) {
    const user = await db.user.create({
      data: { id: randomUUID(), name, email: email(name), emailVerified: true },
    });
    await db.account.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword(password!),
      },
    });
    await db.membership.create({ data: { tenantId, userId: user.id, role } });
  }
  await createUser("admin", "NETWORK_ADMIN");
  await createUser("docente", "TEACHER");
  await createUser("familia", "FAMILY");

  const course = await db.course.create({ data: { tenantId, name: "Fundamental" } });
  const grade = await db.gradeLevel.create({
    data: { tenantId, courseId: course.id, name: "1º ano", position: 1 },
  });
  const subject = await db.subject.create({ data: { tenantId, name: "Matemática" } });
  const year = await db.academicYear.create({
    data: { tenantId, schoolId: school.id, year: 2027, termScheme: "BIMESTER" },
  });
  await db.term.create({
    data: {
      tenantId,
      academicYearId: year.id,
      number: 1,
      startsOn: day("2027-02-01"),
      endsOn: day("2027-04-30"),
    },
  });
  await db.curriculum.create({
    data: {
      tenantId,
      academicYearId: year.id,
      gradeLevelId: grade.id,
      subjectId: subject.id,
      annualHours: 160,
    },
  });
  const group = await db.classGroup.create({
    data: {
      tenantId,
      academicYearId: year.id,
      gradeLevelId: grade.id,
      name: "1º ano A",
      shift: "MORNING",
      capacity: 10,
    },
  });
  const teacher = await db.teacher.create({
    data: {
      tenantId,
      name: "Docente",
      email: email("docente"),
      schools: { create: { schoolId: school.id } },
    },
  });
  await db.teachingAssignment.create({
    data: { tenantId, classGroupId: group.id, subjectId: subject.id, teacherId: teacher.id },
  });
  const student = await db.student.create({
    data: { tenantId, schoolId: school.id, name: "Aluno E2E", birthDate: day("2019-03-01") },
  });
  const guardian = await db.guardian.create({
    data: { tenantId, name: "Responsável E2E", email: email("familia") },
  });
  await db.studentGuardian.create({
    data: { tenantId, studentId: student.id, guardianId: guardian.id, relationship: "MOTHER" },
  });
  /* O teste sem conexão começa com a matrícula feita. */
  if (process.env.E2E_ENROLL) {
    await db.enrollment.create({
      data: {
        tenantId,
        studentId: student.id,
        classGroupId: group.id,
        year: 2027,
        startedOn: day("2027-02-01"),
        history: {
          create: {
            event: "ENROLLED",
            className: group.name,
            effectiveOn: day("2027-02-01"),
            actorUserId: "e2e",
          },
        },
      },
    });
  }
  await db.$disconnect();
  process.stdout.write(group.id);
}

void main();
