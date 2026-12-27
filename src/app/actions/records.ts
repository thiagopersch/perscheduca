"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/run-action";
import * as records from "@/modules/academic/records";
import * as enrollment from "@/modules/enrollment/service";
import * as school from "@/modules/school/service";

const DONE = "Pronto.";

export async function updateCourse(id: string, input: unknown) {
  return runAction("Curso atualizado.", (actor) => records.updateCourse(actor, id, input));
}

export async function updateGradeLevel(id: string, input: unknown) {
  return runAction("Série atualizada.", (actor) => records.updateGradeLevel(actor, id, input));
}

export async function updateSubject(id: string, input: unknown) {
  return runAction("Disciplina atualizada.", (actor) => records.updateSubject(actor, id, input));
}

export async function removeCourse(id: string) {
  return runAction(DONE, (actor) => records.removeCourse(actor, id));
}

export async function removeGradeLevel(id: string) {
  return runAction(DONE, (actor) => records.removeGradeLevel(actor, id));
}

export async function removeSubject(id: string) {
  return runAction(DONE, (actor) => records.removeSubject(actor, id));
}

export async function restoreCatalogItem(kind: records.CatalogKind, id: string) {
  return runAction("Reativado.", (actor) => records.restoreCatalogItem(actor, kind, id));
}

/* Nas telas de detalhe o registro pode deixar de existir: volta para a lista. */
async function removeAndLeave(
  path: string,
  operation: Parameters<typeof runAction>[1],
): Promise<ActionResult> {
  const result = await runAction(DONE, operation);
  if (result.ok) redirect(path);
  return result;
}

export async function removeSchool(id: string) {
  return removeAndLeave("/gestao/escolas", (actor) => school.removeSchool(actor, id));
}

export async function restoreSchool(id: string) {
  return runAction("Escola reativada.", (actor) => school.restoreSchool(actor, id));
}

export async function removeClassGroup(id: string) {
  return removeAndLeave("/turmas", (actor) => records.removeClassGroup(actor, id));
}

export async function restoreClassGroup(id: string) {
  return runAction("Turma reativada.", (actor) => records.restoreClassGroup(actor, id));
}

export async function removeTeacher(id: string) {
  return removeAndLeave("/gestao/professores", (actor) => records.removeTeacher(actor, id));
}

export async function restoreTeacher(id: string) {
  return runAction("Professor reativado.", (actor) => records.restoreTeacher(actor, id));
}

export async function removeStudent(id: string) {
  return removeAndLeave("/alunos", (actor) => enrollment.removeStudent(actor, id));
}

export async function restoreStudent(id: string) {
  return runAction("Aluno reativado.", (actor) => enrollment.restoreStudent(actor, id));
}

export async function createRoom(input: unknown) {
  return runAction("Sala cadastrada.", (actor) => records.createRoom(actor, input));
}

export async function updateRoom(id: string, input: unknown) {
  return runAction("Sala atualizada.", (actor) => records.updateRoom(actor, id, input));
}

export async function removeRoom(id: string) {
  return runAction(DONE, (actor) => records.removeRoom(actor, id));
}

export async function restoreRoom(id: string) {
  return runAction("Sala reativada.", (actor) => records.restoreRoom(actor, id));
}
