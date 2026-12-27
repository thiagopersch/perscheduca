import { z } from "zod";
import { isoDate, name } from "@/lib/fields";

/* Nota de 0 a 10, com até duas casas; aceita vírgula. Vazio apaga. */
export const gradeValue = z
  .string()
  .trim()
  .transform((value) => value.replace(",", "."))
  .refine(
    (value) => value === "" || (/^\d{1,2}(\.\d{1,2})?$/.test(value) && Number(value) <= 10),
    "Informe uma nota de 0 a 10.",
  );

export const assessmentSchema = z.object({
  classGroupId: z.uuid(),
  subjectId: z.uuid(),
  termId: z.uuid("Escolha o período."),
  name,
  date: isoDate,
  weight: z.coerce.number("Informe o peso.").positive("O peso é maior que zero.").max(100),
});

export const scoreSchema = z.object({
  assessmentId: z.uuid(),
  enrollmentId: z.uuid(),
  value: gradeValue,
});

export const recoverySchema = z.object({
  termId: z.uuid(),
  subjectId: z.uuid(),
  enrollmentId: z.uuid(),
  value: gradeValue,
});

export const examSchema = z.object({
  subjectId: z.uuid(),
  enrollmentId: z.uuid(),
  value: gradeValue,
});

export const periodSchema = z.object({ classGroupId: z.uuid(), termId: z.uuid() });

export const reopenSchema = periodSchema.extend({
  reason: z.string().trim().min(5, "Informe o motivo da reabertura.").max(500),
});
