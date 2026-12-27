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

export const gradeLevelUpdateSchema = gradeLevelSchema.omit({ courseId: true });

export const teacherSchema = z.object({
  name,
  email: optionalEmail,
  schoolIds: z.array(z.uuid()).min(1, "Escolha pelo menos uma escola."),
  subjectIds: z.array(z.uuid()).default([]),
});

export const SHIFTS = {
  MORNING: "Manhã",
  AFTERNOON: "Tarde",
  EVENING: "Noite",
  FULL_TIME: "Integral",
} as const;

export type Shift = keyof typeof SHIFTS;

const capacity = z.coerce
  .number("Informe a capacidade.")
  .int("Informe um número inteiro.")
  .min(1, "Informe a capacidade.")
  .max(200, "Use no máximo 200.");

const shift = z.enum(Object.keys(SHIFTS) as [Shift, ...Shift[]], "Escolha o turno.");

const roomId = z
  .union([z.literal(""), z.uuid("Escolha a sala.")])
  .optional()
  .transform((value) => value || null);

export const roomSchema = z.object({
  schoolId: z.uuid("Escolha a escola."),
  name,
  capacity,
});

export const classGroupSchema = z.object({
  academicYearId: z.uuid("Escolha a escola e o ano."),
  gradeLevelId: z.uuid("Escolha a série."),
  name,
  shift,
  capacity,
  roomId,
});

export const classGroupUpdateSchema = z.object({ name, shift, capacity, roomId });

export const assignmentSchema = z.object({
  subjectId: z.uuid("Escolha a disciplina."),
  teacherId: z.uuid("Escolha o professor."),
});

export const ATTENDANCE_MODES = {
  PER_LESSON: "Por aula",
  DAILY: "Por dia",
} as const;

export const attendanceModeSchema = z.object({
  attendanceMode: z.enum(["PER_LESSON", "DAILY"], "Escolha como é a chamada."),
});
