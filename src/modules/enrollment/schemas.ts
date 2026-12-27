import { z } from "zod";
import { isoDate, name, optionalCpf, optionalEmail, optionalNis, optionalText } from "@/lib/fields";

export const RELATIONSHIPS = {
  MOTHER: "Mãe",
  FATHER: "Pai",
  GRANDPARENT: "Avó ou avô",
  LEGAL_GUARDIAN: "Responsável legal",
  OTHER: "Outro",
} as const;

export type Relationship = keyof typeof RELATIONSHIPS;

const birthDate = isoDate.refine(
  (date) => date <= new Date() && date.getUTCFullYear() >= 1900,
  "Data de nascimento inválida.",
);

export const studentSchema = z.object({
  schoolId: z.uuid("Escolha a escola."),
  name,
  birthDate,
  cpf: optionalCpf,
  code: optionalText,
  /* Só para o relatório de frequência do Bolsa Família. */
  nis: optionalNis,
  /* Dá ao próprio aluno o acesso ao portal. */
  email: optionalEmail,
});

export const guardianSchema = z.object({
  name,
  relationship: z.enum(
    Object.keys(RELATIONSHIPS) as [Relationship, ...Relationship[]],
    "Escolha o parentesco.",
  ),
  cpf: optionalCpf,
  phone: optionalText,
  email: optionalEmail,
});

export const ENROLLMENT_EVENTS = {
  ENROLLED: "Matrícula",
  CLASS_CHANGED: "Troca de turma",
  TRANSFERRED: "Transferência (saída)",
  CANCELLED: "Cancelamento",
} as const;

export const enrollSchema = z.object({
  classGroupId: z.uuid("Escolha a turma."),
  studentIds: z
    .array(z.uuid())
    .min(1, "Escolha pelo menos um aluno.")
    .max(200, "Use no máximo 200."),
  effectiveOn: isoDate,
});

export const classChangeSchema = z.object({
  classGroupId: z.uuid("Escolha a turma."),
  effectiveOn: isoDate,
  reason: name,
});

export const exitSchema = z.object({
  kind: z.enum(["TRANSFERRED", "CANCELLED"], "Escolha o tipo."),
  effectiveOn: isoDate,
  reason: name,
});

export const lookupSchema = z.object({
  document: z.string().trim().min(1, "Informe o CPF ou o código.").max(150),
});
