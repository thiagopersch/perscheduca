import { z } from "zod";
import { isoDate } from "@/lib/fields";

export const rollSchema = z.object({
  classGroupId: z.uuid(),
  /* Vazio quando a série faz chamada por dia. */
  subjectId: z.uuid().nullable(),
  date: isoDate,
});

export const saveRollSchema = rollSchema.extend({
  periods: z.coerce.number().int().min(1, "Informe a quantidade de aulas.").max(10),
  absentIds: z.array(z.uuid()).max(500),
  /* Identifica o envio da fila offline: repetir não faz nada. */
  key: z.uuid().optional(),
});

export type SaveRollInput = z.input<typeof saveRollSchema>;
