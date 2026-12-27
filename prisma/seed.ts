/*
 * Escola de demonstração e um usuário por perfil. Só para desenvolvimento local.
 * Pode rodar mais de uma vez.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type Role } from "../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

const USERS: { email: string; name: string; role: Role }[] = [
  { email: "admin@demo.test", name: "Admin Demo", role: "NETWORK_ADMIN" },
  { email: "direcao@demo.test", name: "Direção Demo", role: "SCHOOL_MANAGEMENT" },
  { email: "secretaria@demo.test", name: "Secretaria Demo", role: "SECRETARY" },
  { email: "professor@demo.test", name: "Professor Demo", role: "TEACHER" },
  { email: "familia@demo.test", name: "Família Demo", role: "FAMILY" },
];

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const TERMS = [
  ["2027-02-01", "2027-04-23"],
  ["2027-04-26", "2027-07-09"],
  ["2027-07-26", "2027-10-08"],
  ["2027-10-11", "2027-12-21"],
] as const;

const HOLIDAYS = [
  ["2027-04-21", "Tiradentes"],
  ["2027-09-07", "Independência do Brasil"],
  ["2027-10-12", "Nossa Senhora Aparecida"],
  ["2027-11-02", "Finados"],
  ["2027-11-15", "Proclamação da República"],
] as const;

const SUBJECTS = ["Língua Portuguesa", "Matemática", "Ciências", "História", "Geografia"];
const GRADES = ["1º ano", "2º ano", "3º ano", "4º ano", "5º ano"];
const STUDENTS = ["Alice", "Bernardo", "Cecília", "Davi", "Helena"];

async function seedSchool(db: PrismaClient, tenantId: string) {
  const name = "Escola Municipal Demonstração";
  const school =
    (await db.school.findFirst({ where: { tenantId, name } })) ??
    (await db.school.create({ data: { tenantId, name } }));

  const staff = await db.membership.findMany({
    where: { tenantId, role: { in: ["SCHOOL_MANAGEMENT", "SECRETARY"] } },
  });
  await db.membershipSchool.createMany({
    data: staff.map((member) => ({ tenantId, membershipId: member.id, schoolId: school.id })),
    skipDuplicates: true,
  });

  const year =
    (await db.academicYear.findFirst({ where: { schoolId: school.id, year: 2027 } })) ??
    (await db.academicYear.create({
      data: { tenantId, schoolId: school.id, year: 2027, termScheme: "BIMESTER" },
    }));
  await db.term.createMany({
    data: TERMS.map(([startsOn, endsOn], index) => ({
      tenantId,
      academicYearId: year.id,
      number: index + 1,
      startsOn: day(startsOn),
      endsOn: day(endsOn),
    })),
    skipDuplicates: true,
  });
  await db.calendarDay.createMany({
    data: HOLIDAYS.map(([date, description]) => ({
      tenantId,
      academicYearId: year.id,
      date: day(date),
      kind: "HOLIDAY" as const,
      description,
    })),
    skipDuplicates: true,
  });

  await db.course.createMany({
    data: [{ tenantId, name: "Ensino Fundamental" }],
    skipDuplicates: true,
  });
  const course = await db.course.findFirstOrThrow({
    where: { tenantId, name: "Ensino Fundamental" },
  });
  await db.gradeLevel.createMany({
    data: GRADES.map((grade, index) => ({
      tenantId,
      courseId: course.id,
      name: grade,
      position: index + 1,
    })),
    skipDuplicates: true,
  });
  await db.subject.createMany({
    data: SUBJECTS.map((subject) => ({ tenantId, name: subject })),
    skipDuplicates: true,
  });
  const grades = await db.gradeLevel.findMany({ where: { courseId: course.id } });
  const subjects = await db.subject.findMany({ where: { tenantId, name: { in: SUBJECTS } } });
  await db.curriculum.createMany({
    data: grades.flatMap((grade) =>
      subjects.map((subject) => ({
        tenantId,
        academicYearId: year.id,
        gradeLevelId: grade.id,
        subjectId: subject.id,
        annualHours: 160,
      })),
    ),
    skipDuplicates: true,
  });

  const email = "docente@demo.test";
  const teacher =
    (await db.teacher.findFirst({ where: { tenantId, email } })) ??
    (await db.teacher.create({ data: { tenantId, email, name: "Docente Demonstração" } }));
  await db.teacherSchool.createMany({
    data: [{ tenantId, teacherId: teacher.id, schoolId: school.id }],
    skipDuplicates: true,
  });
  await db.teacherSubject.createMany({
    data: subjects.slice(0, 2).map((subject) => ({
      tenantId,
      teacherId: teacher.id,
      subjectId: subject.id,
    })),
    skipDuplicates: true,
  });

  await db.student.createMany({
    data: STUDENTS.map((first, index) => ({
      tenantId,
      schoolId: school.id,
      name: `${first} Demonstração`,
      birthDate: day(`201${index + 4}-03-15`),
      code: `DEMO${index + 1}`,
    })),
    skipDuplicates: true,
  });
}

async function main() {
  const url = new URL(process.env.MIGRATION_DATABASE_URL ?? "");
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("O seed de demonstração só roda em banco local.");
  }
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("Defina SEED_PASSWORD com pelo menos 12 caracteres no .env.");
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
  const tenant =
    (await db.tenant.findFirst({ where: { name: "Rede Demonstração" } })) ??
    (await db.tenant.create({ data: { name: "Rede Demonstração" } }));
  const passwordHash = await hashPassword(password);

  for (const { email, name, role } of USERS) {
    const user = await db.user.upsert({
      where: { email },
      create: { id: randomUUID(), email, name, emailVerified: true },
      update: {},
    });
    const account = await db.account.findFirst({ where: { userId: user.id } });
    if (!account) {
      await db.account.create({
        data: {
          id: randomUUID(),
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
    }
    await db.membership.upsert({
      where: { userId_tenantId_role: { userId: user.id, tenantId: tenant.id, role } },
      create: { userId: user.id, tenantId: tenant.id, role },
      update: {},
    });
  }
  await seedSchool(db, tenant.id);
  await db.$disconnect();
  console.log("Dados de demonstração prontos.");
}

void main();
