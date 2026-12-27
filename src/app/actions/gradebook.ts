"use server";

import { runAction } from "@/lib/run-action";
import * as academic from "@/modules/academic/service";
import * as assessment from "@/modules/assessment/service";
import * as documents from "@/modules/documents/service";
import * as school from "@/modules/school/service";

export async function createAssessment(
  classGroupId: string,
  subjectId: string,
  termId: string,
  input: unknown,
) {
  return runAction("Avaliação criada.", (actor) =>
    assessment.createAssessment(actor, {
      ...(input as Record<string, unknown>),
      classGroupId,
      subjectId,
      termId,
    }),
  );
}

export async function removeAssessment(assessmentId: string) {
  return runAction("Avaliação removida.", (actor) =>
    assessment.removeAssessment(actor, assessmentId),
  );
}

export async function saveScore(input: unknown) {
  return runAction("Salvo.", (actor) => assessment.saveScore(actor, input));
}

export async function saveRecovery(classGroupId: string, input: unknown) {
  return runAction("Salvo.", (actor) => assessment.saveRecovery(actor, classGroupId, input));
}

export async function saveFinalExam(input: unknown) {
  return runAction("Salvo.", (actor) => assessment.saveFinalExam(actor, input));
}

export async function closePeriod(classGroupId: string, termId: string) {
  return runAction("Período fechado.", (actor) =>
    assessment.closePeriod(actor, { classGroupId, termId }),
  );
}

export async function reopenPeriod(classGroupId: string, termId: string, input: unknown) {
  return runAction("Período reaberto.", (actor) =>
    assessment.reopenPeriod(actor, { ...(input as Record<string, unknown>), classGroupId, termId }),
  );
}

export async function saveAssessmentRules(yearId: string, input: unknown) {
  return runAction("Regras salvas.", (actor) => school.saveAssessmentRules(actor, yearId, input));
}

export async function setAttendanceMode(gradeLevelId: string, input: unknown) {
  return runAction("Forma de chamada salva.", (actor) =>
    academic.setAttendanceMode(actor, gradeLevelId, input),
  );
}

export async function requestBatch(classGroupId: string) {
  return runAction("Boletins em geração. Atualize a página em instantes.", (actor) =>
    documents.requestBatch(actor, classGroupId),
  );
}
