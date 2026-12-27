"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { toFailure, type ActionResult } from "@/lib/action-result";
import type { Actor } from "@/lib/authorization";
import { requireActor } from "@/lib/session";
import * as academic from "@/modules/academic/service";
import * as enrollment from "@/modules/enrollment/service";
import * as school from "@/modules/school/service";

/* Só entrega a entrada ao serviço, que autoriza, valida e audita. */
async function run(
  message: string,
  operation: (actor: Actor) => Promise<unknown>,
): Promise<ActionResult> {
  const actor = await requireActor();
  try {
    await operation(actor);
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (error) {
    return toFailure(error);
  }
}

export async function createSchool(input: unknown) {
  return run("Escola cadastrada.", (actor) => school.createSchool(actor, input));
}

export async function updateSchool(schoolId: string, input: unknown) {
  return run("Escola atualizada.", (actor) => school.updateSchool(actor, schoolId, input));
}

export async function createAcademicYear(schoolId: string, input: unknown) {
  return run("Ano letivo criado.", (actor) => school.createAcademicYear(actor, schoolId, input));
}

export async function saveTerms(yearId: string, input: unknown) {
  return run("Períodos salvos.", (actor) => school.saveTerms(actor, yearId, input));
}

export async function addCalendarDay(yearId: string, input: unknown) {
  return run("Data incluída.", (actor) => school.addCalendarDay(actor, yearId, input));
}

export async function removeCalendarDay(dayId: string) {
  return run("Data removida.", (actor) => school.removeCalendarDay(actor, dayId));
}

export async function createCourse(input: unknown) {
  return run("Curso cadastrado.", (actor) => academic.createCourse(actor, input));
}

export async function createGradeLevel(input: unknown) {
  return run("Série cadastrada.", (actor) => academic.createGradeLevel(actor, input));
}

export async function createSubject(input: unknown) {
  return run("Disciplina cadastrada.", (actor) => academic.createSubject(actor, input));
}

export async function saveCurriculumItem(yearId: string, input: unknown) {
  return run("Matriz atualizada.", (actor) => academic.saveCurriculumItem(actor, yearId, input));
}

export async function removeCurriculumItem(itemId: string) {
  return run("Disciplina removida.", (actor) => academic.removeCurriculumItem(actor, itemId));
}

export async function createTeacher(input: unknown) {
  return run("Professor cadastrado.", (actor) => academic.createTeacher(actor, input));
}

export async function updateTeacher(teacherId: string, input: unknown) {
  return run("Professor atualizado.", (actor) => academic.updateTeacher(actor, teacherId, input));
}

export async function createStudent(input: unknown): Promise<ActionResult> {
  let id = "";
  const result = await run("Aluno cadastrado.", async (actor) => {
    id = (await enrollment.createStudent(actor, input)).id;
  });
  if (result.ok) redirect(`/alunos/${id}`);
  return result;
}

export async function updateStudent(studentId: string, input: unknown) {
  return run("Aluno atualizado.", (actor) => enrollment.updateStudent(actor, studentId, input));
}

export async function addGuardian(studentId: string, input: unknown) {
  return run("Responsável incluído.", (actor) => enrollment.addGuardian(actor, studentId, input));
}

export async function removeGuardian(studentId: string, guardianId: string) {
  return run("Responsável removido.", (actor) =>
    enrollment.removeGuardian(actor, studentId, guardianId),
  );
}
