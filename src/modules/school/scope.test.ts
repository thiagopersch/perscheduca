/* Direção e secretaria de uma escola não leem nem gravam dados de outra. */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { createActor, createSchoolRecord } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import {
  createCourse,
  createGradeLevel,
  createSubject,
  createTeacher,
  getTeacher,
  listCurriculum,
  listTeachers,
  saveCurriculumItem,
  updateTeacher,
} from "../academic/service";
import {
  addGuardian,
  createStudent,
  getStudent,
  listStudents,
  updateStudent,
} from "../enrollment/service";
import {
  addCalendarDay,
  createAcademicYear,
  createSchool,
  getAcademicYear,
  getSchool,
  listSchools,
  saveTerms,
  updateSchool,
} from "./service";

let adminA: Actor;
let adminB: Actor;
let managerOne: Actor;
let managerTwo: Actor;
let secretaryOne: Actor;
let secretaryTwo: Actor;
let schoolOne: string;
let schoolTwo: string;

const FORBIDDEN = { code: "forbidden" };
const NOT_FOUND = { code: "not_found" };

const student = (schoolId: string) => ({
  schoolId,
  name: "Aluno de Teste",
  birthDate: "2015-03-10",
});

beforeAll(async () => {
  const a = await createTenant();
  const b = await createTenant();
  schoolOne = (await createSchoolRecord(a.id)).id;
  schoolTwo = (await createSchoolRecord(a.id)).id;
  adminA = await createActor(a.id, "NETWORK_ADMIN");
  adminB = await createActor(b.id, "NETWORK_ADMIN");
  managerOne = await createActor(a.id, "SCHOOL_MANAGEMENT", [schoolOne]);
  managerTwo = await createActor(a.id, "SCHOOL_MANAGEMENT", [schoolTwo]);
  secretaryOne = await createActor(a.id, "SECRETARY", [schoolOne]);
  secretaryTwo = await createActor(a.id, "SECRETARY", [schoolTwo]);
});

describe("escolas e calendário", () => {
  it("só o admin cria escola", async () => {
    await expect(createSchool(managerOne, { name: randomUUID() })).rejects.toMatchObject(FORBIDDEN);
    await expect(createSchool(adminA, { name: randomUUID() })).resolves.toBeDefined();
  });

  it("cada perfil lista só as suas escolas", async () => {
    expect((await listSchools(secretaryOne)).map((school) => school.id)).toEqual([schoolOne]);
    await expect(getSchool(managerOne, schoolTwo)).rejects.toMatchObject(FORBIDDEN);
    await expect(updateSchool(managerOne, schoolTwo, { name: "Outra" })).rejects.toMatchObject(
      FORBIDDEN,
    );
  });

  it("outra escola não mexe no ano letivo", async () => {
    const year = await createAcademicYear(managerOne, schoolOne, {
      year: "2026",
      termScheme: "TRIMESTER",
    });

    await expect(getAcademicYear(managerTwo, year.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(
      addCalendarDay(managerTwo, year.id, {
        date: "2026-04-21",
        kind: "HOLIDAY",
        description: "Tiradentes",
      }),
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(getAcademicYear(adminB, year.id)).rejects.toMatchObject(NOT_FOUND);
  });

  it("grava os períodos, conta os dias letivos e audita", async () => {
    const year = await createAcademicYear(adminA, schoolTwo, {
      year: "2026",
      termScheme: "TRIMESTER",
    });
    await expect(saveTerms(adminA, year.id, { terms: [] })).rejects.toMatchObject({
      code: "invalid_terms",
    });
    await saveTerms(adminA, year.id, {
      terms: [
        { startsOn: "2026-02-02", endsOn: "2026-05-15" },
        { startsOn: "2026-05-18", endsOn: "2026-08-28" },
        { startsOn: "2026-08-31", endsOn: "2026-12-18" },
      ],
    });

    expect((await getAcademicYear(adminA, year.id)).schoolDays).toBe(230);
    expect(
      await admin.auditLog.count({ where: { entityId: year.id, action: "terms.saved" } }),
    ).toBe(1);
  });
});

describe("currículo e professores", () => {
  it("só o admin cria cursos, séries e disciplinas", async () => {
    await expect(createCourse(managerOne, { name: "Médio" })).rejects.toMatchObject(FORBIDDEN);
    await expect(createSubject(managerOne, { name: "Artes" })).rejects.toMatchObject(FORBIDDEN);
    await expect(
      createGradeLevel(managerOne, { courseId: randomUUID(), name: "1º ano", position: "1" }),
    ).rejects.toMatchObject(FORBIDDEN);
  });

  it("monta a matriz da própria escola e não a da outra", async () => {
    await createCourse(adminA, { name: "Fundamental" });
    const course = await admin.course.findFirstOrThrow({ where: { tenantId: adminA.tenantId } });
    await createGradeLevel(adminA, { courseId: course.id, name: "1º ano", position: "1" });
    await createSubject(adminA, { name: "Matemática" });
    const grade = await admin.gradeLevel.findFirstOrThrow({ where: { courseId: course.id } });
    const subject = await admin.subject.findFirstOrThrow({ where: { tenantId: adminA.tenantId } });
    const year = await createAcademicYear(managerOne, schoolOne, {
      year: "2027",
      termScheme: "BIMESTER",
    });
    const item = { gradeLevelId: grade.id, subjectId: subject.id, annualHours: "160" };

    await saveCurriculumItem(managerOne, year.id, item);
    await saveCurriculumItem(managerOne, year.id, { ...item, annualHours: "200" });

    expect((await listCurriculum(managerOne, year.id)).map((row) => row.annualHours)).toEqual([
      200,
    ]);
    await expect(listCurriculum(managerTwo, year.id)).rejects.toMatchObject(FORBIDDEN);
    await expect(saveCurriculumItem(managerTwo, year.id, item)).rejects.toMatchObject(FORBIDDEN);
  });

  it("não aceita disciplina de outra rede", async () => {
    await createSubject(adminB, { name: "História" });
    const foreign = await admin.subject.findFirstOrThrow({ where: { tenantId: adminB.tenantId } });

    await expect(
      createTeacher(adminA, { name: "Docente", schoolIds: [schoolOne], subjectIds: [foreign.id] }),
    ).rejects.toThrow();
  });

  it("direção só vê e altera professores das suas escolas", async () => {
    const email = `${randomUUID()}@exemplo.test`;
    await createTeacher(managerOne, { name: "Docente Um", email, schoolIds: [schoolOne] });
    const { id } = await admin.teacher.findFirstOrThrow({ where: { email } });

    expect((await listTeachers(managerTwo)).map((teacher) => teacher.id)).not.toContain(id);
    expect(await getTeacher(managerTwo, id)).toBeNull();
    await expect(
      updateTeacher(managerTwo, id, { name: "Alterado", schoolIds: [schoolTwo] }),
    ).rejects.toMatchObject(NOT_FOUND);
    await expect(
      createTeacher(managerTwo, { name: "Docente Dois", schoolIds: [schoolOne] }),
    ).rejects.toMatchObject(FORBIDDEN);
  });
});

describe("alunos e responsáveis", () => {
  it("secretaria não lê nem grava aluno de outra escola", async () => {
    const { id } = await createStudent(secretaryOne, student(schoolOne));

    expect((await listStudents(secretaryTwo)).total).toBe(0);
    await expect(getStudent(secretaryTwo, id)).rejects.toMatchObject(NOT_FOUND);
    await expect(updateStudent(secretaryTwo, id, student(schoolTwo))).rejects.toMatchObject(
      NOT_FOUND,
    );
    await expect(createStudent(secretaryTwo, student(schoolOne))).rejects.toMatchObject(FORBIDDEN);
    await expect(listStudents(secretaryTwo, { schoolId: schoolOne })).rejects.toMatchObject(
      FORBIDDEN,
    );
    await expect(getStudent(adminB, id)).rejects.toMatchObject(NOT_FOUND);
  });

  it("não transfere o aluno para uma escola sem acesso", async () => {
    const { id } = await createStudent(secretaryOne, student(schoolOne));

    await expect(updateStudent(secretaryOne, id, student(schoolTwo))).rejects.toMatchObject(
      FORBIDDEN,
    );
  });

  it("reaproveita o responsável pelo CPF e valida o documento", async () => {
    const first = await createStudent(secretaryOne, student(schoolOne));
    const second = await createStudent(secretaryOne, student(schoolOne));
    const guardian = { name: "Responsável", relationship: "MOTHER", cpf: "529.982.247-25" };

    await addGuardian(secretaryOne, first.id, guardian);
    await addGuardian(secretaryOne, second.id, guardian);

    const one = await getStudent(secretaryOne, first.id);
    const two = await getStudent(secretaryOne, second.id);
    expect(one.guardians[0]?.guardianId).toBe(two.guardians[0]?.guardianId);
    await expect(
      addGuardian(secretaryOne, first.id, { ...guardian, cpf: "111.111.111-11" }),
    ).rejects.toThrow();
  });

  it("nega professor e família", async () => {
    const teacher = await createActor(adminA.tenantId, "TEACHER");
    const family = await createActor(adminA.tenantId, "FAMILY");

    await expect(listStudents(teacher)).rejects.toMatchObject(FORBIDDEN);
    await expect(listTeachers(family)).rejects.toMatchObject(FORBIDDEN);
    await expect(listSchools(family)).rejects.toMatchObject(FORBIDDEN);
  });
});
