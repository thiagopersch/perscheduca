"use server";

import { toFailure, type ActionResult } from "@/lib/action-result";
import { getSession } from "@/lib/session";
import { acceptInvitation } from "@/modules/identity/service";

type AcceptResult = Extract<ActionResult, { ok: false }> | { ok: true; email: string | null };

export async function acceptInvitationAction(token: string, input: unknown): Promise<AcceptResult> {
  try {
    const session = await getSession();
    const { email, createdAccount } = await acceptInvitation(
      token,
      input,
      session?.user.id ?? null,
    );
    /* O e-mail volta só quando a conta é nova, para o login automático. */
    return { ok: true, email: createdAccount ? email : null };
  } catch (error) {
    return toFailure(error) as AcceptResult;
  }
}
