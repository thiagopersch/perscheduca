import { z } from "zod";

export const CONSENT_PURPOSES = {
  IMAGE: "Uso de imagem",
  OPTIONAL_COMMUNICATION: "Comunicação opcional",
  HEALTH_DATA: "Dados de saúde",
} as const;

export type ConsentPurpose = keyof typeof CONSENT_PURPOSES;

export const consentSchema = z.object({
  guardianId: z.uuid("Escolha o responsável."),
  purpose: z.enum(
    Object.keys(CONSENT_PURPOSES) as [ConsentPurpose, ...ConsentPurpose[]],
    "Escolha a finalidade.",
  ),
  granted: z.enum(["yes", "no"], "Informe a resposta.").transform((value) => value === "yes"),
});
