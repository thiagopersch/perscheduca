import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { withTenant } from "@/lib/tenant";
import { createActor, createSchoolRecord } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import {
  assignTeacher,
  createClassGroup,
  getClassGroup,
  listClassGroups,
  removeCurriculumItem,
  saveCurriculumItem,
  updateClassGroup,
  updateTeacher,
} from "../academic/service";
import { createAcademicYear } from "../school/service";
import {
  changeClass,
  closeEnrollment,
  createStudent,
  enrollStudents,
  findTransferredStudent,
  getStudentRecord,
  listCandidates,
  listStudents,
  updateStudent,
} from "./service";

let adminA: Actor;
let manager: Actor;
let secretaryOne: Actor;
let secretaryTwo: Actor;
let schoolOne: string;
let schoolTwo: string;
let gradeId: string;
let subjectId: string;
let yearOne: string;
let yearTwo: string;

beforeAll(async () => {
  const tenant = await createTenant();
  const tenantId = tenant.id;
  schoolOne = (await createSchoolRecord(tenantId)).id;
  schoolTwo = (await createSchoolRecord(tenantId)).id;
  adminA = await createActor(tenantId, "NETWORK_ADMIN");
  manager = await createActor(tenantId, "SCHOOL_MANAGEMENT", [schoolOne]);
  secretaryOne = await createActor(tenantId, "SECRETARY", [schoolOne]);
  secretaryTwo = await createActor(tenantId, "SECRETARY", [schoolTwo]);
  const course = await admin.course.create({ data: { tenantId, name: "Fundamental" } });
  gradeId = (
    await admin.gradeLevel.create({
      data: { tenantId, courseId: course.id, name: "1º ano", position: 1 },
    })
  ).id;
  subjectId = (await admin.subject.create({ data: { tenantId, name: "Matemática" } })).id;
  const year = { year: "2027", termScheme: "BIMESTER" };
  yearOne = (await createAcademicYear(adminA, schoolOne, year)).id;
  yearTwo = (await createAcademicYear(adminA, schoolTwo, year)).id;
});

const newClass = (academicYearId = yearOne, capacity = 30) =>
  createClassGroup(adminA, {
    academicYearId,
    gradeLevelId: gradeId,
    name: `Turma ${randomUUID().slice(0, 8)}`,
    shift: "MORNING",
    capacity: String(capacity),
  });

const newStudent = (actor = secretaryOne, schoolId = schoolOne, code: string = randomUUID()) =>
  createStudent(actor, { schoolId, name: "Aluno de Teste", birthDate: "2019-03-10", code });

const enroll = (classGroupId: string, studentIds: string[], actor = secretaryOne) =>
  enrollStudents(actor, { classGroupId, studentIds, effectiveOn: "2027-02-01" });

const activeOf = (studentId: string) =>
  admin.enrollment.findFirstOrThrow({ where: { studentId, status: "ACTIVE" } });

const exit = { effectiveOn: "2027-03-01", reason: "Mudança de cidade" };

describe("matrícula", () => {
  it("não duplica no mesmo ano, nem em outra escola da rede", async () => {
    const first = await newClass();
    const second = await newClass();
    const { id } = await newStudent();
    await enroll(first.id, [id]);

    await expect(enroll(second.id, [id])).rejects.toMatchObject({ code: "duplicate" });
    await expect(enroll((await newClass(yearTwo)).id, [id], secretaryTwo)).rejects.toMatchObject({
      code: "duplicate",
    });
  });

  it("o banco impede duas matrículas simultâneas do mesmo aluno", async () => {
    const [first, second] = [await newClass(), await newClass()];
    const { id } = await newStudent();

    const results = await Promise.allSettled([enroll(first.id, [id]), enroll(second.id, [id])]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await admin.enrollment.count({ where: { studentId: id } })).toBe(1);
  });

  it("não passa da capacidade, mesmo com pedidos simultâneos", async () => {
    const group = await newClass(yearOne, 1);
    const [a, b] = [await newStudent(), await newStudent()];

    const results = await Promise.allSettled([enroll(group.id, [a.id]), enroll(group.id, [b.id])]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await admin.enrollment.count({ where: { classGroupId: group.id } })).toBe(1);
  });

  it("em lote, ou entram todos ou nenhum", async () => {
    const group = await newClass(yearOne, 2);
    const ids = [(await newStudent()).id, (await newStudent()).id, (await newStudent()).id];

    await expect(enroll(group.id, ids)).rejects.toMatchObject({ code: "class_full" });
    expect(await admin.enrollment.count({ where: { classGroupId: group.id } })).toBe(0);

    const { students } = await listCandidates(secretaryOne, group.id);
    expect(students.map((item) => item.id)).toContain(ids[0]);
  });

  it("não baixa a capacidade para menos que os matriculados", async () => {
    const group = await newClass();
    await enroll(group.id, [(await newStudent()).id, (await newStudent()).id]);

    await expect(
      updateClassGroup(adminA, group.id, { name: group.name, shift: "MORNING", capacity: "1" }),
    ).rejects.toMatchObject({ code: "class_full" });
  });

  it("a secretaria de outra escola não vê a turma nem matricula nela", async () => {
    const group = await newClass();
    const { id } = await newStudent(secretaryTwo, schoolTwo);

    await expect(enroll(group.id, [id], secretaryTwo)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(getClassGroup(secretaryTwo, group.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    expect((await listClassGroups(secretaryTwo)).map((item) => item.id)).not.toContain(group.id);
    /* Aluno de outra escola sem transferência não pode ser puxado. */
    await expect(enroll(group.id, [id])).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("mudanças e histórico", () => {
  it("troca de turma e cancela, registrando cada passo", async () => {
    const [first, second] = [await newClass(), await newClass()];
    const { id } = await newStudent();
    await enroll(first.id, [id]);
    const enrollment = await activeOf(id);

    await changeClass(secretaryOne, enrollment.id, {
      classGroupId: second.id,
      effectiveOn: "2027-02-10",
      reason: "Ajuste de turno",
    });
    await closeEnrollment(secretaryOne, enrollment.id, { ...exit, kind: "CANCELLED" });

    const record = await getStudentRecord(secretaryOne, id);
    expect(record.enrollments[0]?.history.map((item) => item.event)).toEqual([
      "ENROLLED",
      "CLASS_CHANGED",
      "CANCELLED",
    ]);
    await expect(
      closeEnrollment(secretaryOne, enrollment.id, { ...exit, kind: "CANCELLED" }),
    ).rejects.toMatchObject({ code: "not_active" });
    /* Cancelada, o aluno pode ser matriculado de novo. */
    await expect(enroll(first.id, [id])).resolves.toBe(1);
  });

  it("o histórico não pode ser alterado nem apagado pela aplicação", async () => {
    await expect(
      withTenant(adminA.tenantId, (tx) => tx.enrollmentHistory.deleteMany()),
    ).rejects.toThrow();
    await expect(
      withTenant(adminA.tenantId, (tx) =>
        tx.enrollmentHistory.updateMany({ data: { reason: "x" } }),
      ),
    ).rejects.toThrow();
  });

  it("transfere entre escolas sem expor o aluno antes da saída", async () => {
    const code = randomUUID();
    const origin = await newClass();
    const { id } = await newStudent(secretaryOne, schoolOne, code);
    await enroll(origin.id, [id]);

    expect(await findTransferredStudent(secretaryTwo, { document: code })).toBeNull();
    await closeEnrollment(secretaryOne, (await activeOf(id)).id, { ...exit, kind: "TRANSFERRED" });
    expect(await findTransferredStudent(secretaryTwo, { document: code })).toEqual({
      id,
      name: "Aluno de Teste",
      birthDate: expect.any(Date),
    });

    await enroll((await newClass(yearTwo)).id, [id], secretaryTwo);

    const destination = await getStudentRecord(secretaryTwo, id);
    expect(destination.student?.id).toBe(id);
    expect(destination.enrollments).toHaveLength(2);
    /* A origem continua vendo o que aconteceu nela, e nada mais. */
    const past = await getStudentRecord(secretaryOne, id);
    expect(past.student).toBeNull();
    expect(past.enrollments.map((item) => item.classGroupId)).toEqual([origin.id]);
    expect(await findTransferredStudent(secretaryOne, { document: code })).toBeNull();
  });

  it("não muda o aluno de escola pelo cadastro enquanto houver matrícula ativa", async () => {
    const { id } = await newStudent(adminA);
    await enroll((await newClass()).id, [id], adminA);

    await expect(
      updateStudent(adminA, id, { schoolId: schoolTwo, name: "A B", birthDate: "2019-03-10" }),
    ).rejects.toMatchObject({ code: "has_enrollment" });
  });

  it("busca por código, só nas próprias escolas", async () => {
    const code = `BUSCA-${randomUUID()}`;
    await newStudent(secretaryOne, schoolOne, code);

    expect((await listStudents(secretaryOne, { query: code.toLowerCase() })).total).toBe(1);
    expect((await listStudents(secretaryTwo, { query: code })).total).toBe(0);
  });
});

describe("atribuição de aulas", () => {
  it("exige disciplina na matriz e professor da escola, e protege o vínculo", async () => {
    const group = await newClass();
    const teacher = await admin.teacher.create({
      data: { tenantId: adminA.tenantId, name: "Docente" },
    });
    const input = { subjectId, teacherId: teacher.id };

    await expect(assignTeacher(manager, group.id, input)).rejects.toMatchObject({
      code: "not_in_curriculum",
    });
    await saveCurriculumItem(adminA, yearOne, {
      gradeLevelId: gradeId,
      subjectId,
      annualHours: "160",
    });
    await expect(assignTeacher(manager, group.id, input)).rejects.toMatchObject({
      code: "not_found",
    });
    await admin.teacherSchool.create({
      data: { tenantId: adminA.tenantId, teacherId: teacher.id, schoolId: schoolOne },
    });
    await assignTeacher(manager, group.id, input);
    await expect(assignTeacher(secretaryOne, group.id, input)).rejects.toMatchObject({
      code: "forbidden",
    });

    const item = await admin.curriculum.findFirstOrThrow({ where: { academicYearId: yearOne } });
    await expect(removeCurriculumItem(adminA, item.id)).rejects.toMatchObject({ code: "in_use" });
    await expect(
      updateTeacher(adminA, teacher.id, { name: "Docente", schoolIds: [schoolTwo] }),
    ).rejects.toMatchObject({ code: "in_use" });
  });
});
