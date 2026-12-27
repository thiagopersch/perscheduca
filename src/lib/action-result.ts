import { z } from "zod";
import { DomainError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

export function toFailure(error: unknown): ActionResult {
  if (error instanceof DomainError) return { ok: false, message: error.message };
  if (error instanceof z.ZodError) {
    return {
      ok: false,
      message: "Confira os campos destacados.",
      fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined>,
    };
  }
  logger.error("action.failed", describeError(error));
  return { ok: false, message: "Não foi possível concluir. Tente de novo em instantes." };
}
