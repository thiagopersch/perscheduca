import { z } from "zod";
import { isoDate } from "@/lib/fields";

export const WEEKDAYS = {
  "1": "Segunda",
  "2": "Terça",
  "3": "Quarta",
  "4": "Quinta",
  "5": "Sexta",
  "6": "Sábado",
} as const;

export const OCCURRENCE_KINDS = {
  INCIDENT: "Ocorrência",
  FOLLOW_UP: "Acompanhamento pedagógico",
} as const;

export const slotSchema = z.object({
  subjectId: z.uuid("Escolha a disciplina."),
  weekday: z.coerce.number("Escolha o dia.").int().min(1, "Escolha o dia.").max(6),
  period: z.coerce.number("Informe o horário.").int().min(1, "Informe o horário.").max(12),
});

const longText = (message: string) => z.string().trim().min(3, message).max(4000);

export const planSchema = z.object({
  subjectId: z.uuid(),
  date: isoDate,
  content: longText("Descreva o planejamento."),
});

export const occurrenceSchema = z.object({
  date: isoDate,
  kind: z.enum(["INCIDENT", "FOLLOW_UP"], "Escolha o tipo."),
  description: longText("Descreva o que aconteceu."),
  sharedWithFamily: z.enum(["yes", "no"], "Escolha."),
});
