"use server";

import { runAction } from "@/lib/run-action";
import * as privacy from "@/modules/privacy/service";

export async function recordConsent(studentId: string, input: unknown) {
  return runAction("Resposta registrada.", (actor) =>
    privacy.recordConsent(actor, studentId, input),
  );
}

export async function anonymizeStudent(studentId: string) {
  return runAction("Dados anonimizados.", (actor) => privacy.anonymizeStudent(actor, studentId));
}
