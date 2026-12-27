"use server";

import { runAction } from "@/lib/run-action";
import * as finance from "@/modules/finance/service";

export async function createFeePlan(input: unknown) {
  return runAction("Plano criado.", (actor) => finance.createFeePlan(actor, input));
}

export async function createContract(studentId: string, input: unknown) {
  return runAction("Contrato criado.", (actor) => finance.createContract(actor, studentId, input));
}

export async function cancelContract(contractId: string) {
  return runAction("Contrato cancelado.", (actor) => finance.cancelContract(actor, contractId));
}
