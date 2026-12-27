import "server-only";
import { revalidatePath } from "next/cache";
import { toFailure, type ActionResult } from "@/lib/action-result";
import { requireActor } from "@/lib/session";

/* Caminho comum das Server Actions: autentica, executa, atualiza a tela. */
export async function runAction(
  message: string,
  operation: (actor: Awaited<ReturnType<typeof requireActor>>) => Promise<unknown>,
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
