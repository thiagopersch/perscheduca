import { z } from "zod";
import { isoDate, name } from "@/lib/fields";

export const schoolSchema = z.object({
  name,
  inepCode: z
    .string()
    .trim()
    .default("")
    .refine((value) => !value || /^\d{8}$/.test(value), "O código INEP tem 8 dígitos.")
    .transform((value) => value || null),
});

export const academicYearSchema = z.object({
  year: z.coerce
    .number("Informe o ano.")
    .int("Informe o ano.")
    .min(2000, "Ano inválido.")
    .max(2100, "Ano inválido."),
  termScheme: z.enum(["BIMESTER", "TRIMESTER"], "Escolha a divisão do ano."),
});

export const termsSchema = z.object({
  terms: z.array(z.object({ startsOn: isoDate, endsOn: isoDate })),
});

export const calendarDaySchema = z.object({
  date: isoDate,
  kind: z.enum(["HOLIDAY", "RECESS", "EXTRA_SCHOOL_DAY"], "Escolha o tipo."),
  description: name,
});

export const assessmentRulesSchema = z.object({
  passingAverage: z.coerce.number("Informe a média.").min(0).max(10),
  minimumAttendance: z.coerce.number("Informe a frequência.").int().min(0).max(100),
  examPassingAverage: z.coerce.number("Informe a média do exame.").min(0).max(10),
});
