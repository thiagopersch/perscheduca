"use server";

import { revalidatePath } from "next/cache";
import { toFailure, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/session";
import { createInvitation, revokeInvitation } from "@/modules/identity/service";

export async function inviteAction(input: unknown): Promise<ActionResult> {
  const actor = await requireActor();
  try {
    const { emailSent } = await createInvitation(actor, input);
    revalidatePath("/gestao/convites");
    return emailSent
      ? { ok: true, message: "Convite enviado por e-mail." }
      : {
          ok: false,
          message: "O convite foi criado, mas o e-mail não saiu. Envie de novo em instantes.",
        };
  } catch (error) {
    return toFailure(error);
  }
}

export async function revokeInvitationAction(input: unknown): Promise<ActionResult> {
  const actor = await requireActor();
  try {
    await revokeInvitation(actor, input);
    revalidatePath("/gestao/convites");
    return { ok: true, message: "Convite cancelado." };
  } catch (error) {
    return toFailure(error);
  }
}
