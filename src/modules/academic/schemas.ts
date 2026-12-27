import { z } from "zod";
import { name, optionalEmail } from "@/lib/fields";

export const courseSchema = z.object({ name });

export const gradeLevelSchema = z.object({
  courseId: z.uuid("Escolha o curso."),
  name,
  position: z.coerce
    .number("Informe a ordem.")
    .int("Informe um número inteiro.")
    .min(1, "Comece em 1.")
    .max(99, "Use no máximo 99."),
});

export const subjectSchema = z.object({ name });

export const curriculumSchema = z.object({
  gradeLevelId: z.uuid("Escolha a série."),
  subjectId: z.uuid("Escolha a disciplina."),
  annualHours: z.coerce
    .number("Informe a carga horária.")
    .int("Informe horas inteiras.")
    .min(1, "Informe a carga horária.")
    .max(2000, "Carga horária alta demais."),
});

export const teacherSchema = z.object({
  name,
  email: optionalEmail,
  schoolIds: z.array(z.uuid()).min(1, "Escolha pelo menos uma escola."),
  subjectIds: z.array(z.uuid()).default([]),
});
