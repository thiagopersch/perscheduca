import { z } from "zod";
import { toFailure } from "@/lib/action-result";
import { DomainError } from "@/lib/errors";
import { getAccess } from "@/lib/session";
import { saveRoll } from "@/modules/attendance/service";

/* Recebe a fila offline de chamadas. 422: recusada; o resto é para tentar de novo. */
export async function POST(request: Request) {
  /* Exigir JSON impede o envio a partir de formulário de outro site. */
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ message: "Formato inválido." }, { status: 415 });
  }
  const access = await getAccess();
  if (!access?.actor) return Response.json({ message: "Entre de novo." }, { status: 401 });
  try {
    const result = await saveRoll(access.actor, await request.json());
    return Response.json(result);
  } catch (error) {
    const rejected = error instanceof DomainError || error instanceof z.ZodError;
    return Response.json(toFailure(error), { status: rejected ? 422 : 500 });
  }
}
