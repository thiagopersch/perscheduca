import { z } from "zod";
import { isoDate, name, optionalCpf, optionalEmail, optionalText } from "@/lib/fields";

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
