"use server";

import { runAction } from "@/lib/run-action";
import * as family from "@/modules/family/service";

export async function confirmRead(announcementId: string) {
  return runAction("Leitura confirmada.", (actor) => family.confirmRead(actor, announcementId));
}

export async function createAnnouncement(input: unknown) {
  return runAction("Comunicado publicado.", (actor) => family.createAnnouncement(actor, input));
}

export async function saveSubscription(input: unknown) {
  return runAction("Avisos ativados neste aparelho.", (actor) =>
    family.saveSubscription(actor, input),
  );
}

export async function requestReenrollment(studentId: string) {
  return runAction("Pedido enviado à secretaria.", (actor) =>
    family.requestReenrollment(actor, studentId),
  );
}

export async function approveReenrollment(requestId: string, input: unknown) {
  return runAction("Rematrícula aprovada.", (actor) =>
    family.approveReenrollment(actor, requestId, input),
  );
}

export async function rejectReenrollment(requestId: string) {
  return runAction("Pedido recusado.", (actor) => family.rejectReenrollment(actor, requestId));
}
