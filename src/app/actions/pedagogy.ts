"use server";

import { runAction } from "@/lib/run-action";
import * as pedagogy from "@/modules/pedagogy/service";

export async function saveSlot(classGroupId: string, input: unknown) {
  return runAction("Horário salvo.", (actor) => pedagogy.saveSlot(actor, classGroupId, input));
}

export async function removeSlot(slotId: string) {
  return runAction("Horário removido.", (actor) => pedagogy.removeSlot(actor, slotId));
}

export async function savePlan(classGroupId: string, subjectId: string, input: unknown) {
  return runAction("Planejamento salvo.", (actor) =>
    pedagogy.savePlan(actor, classGroupId, {
      ...(input as Record<string, unknown>),
      subjectId,
    }),
  );
}

export async function addOccurrence(studentId: string, input: unknown) {
  return runAction("Registro salvo.", (actor) => pedagogy.addOccurrence(actor, studentId, input));
}
