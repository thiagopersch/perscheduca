import { z } from "zod";
import { name, optionalText } from "@/lib/fields";

/* Aceita "1.234,56" e "1234.56"; o valor segue como texto até virar Decimal. */
const decimalText = (message: string) =>
  z
    .string()
    .trim()
    .transform((value) =>
      value.includes(",") ? value.replace(/\./g, "").replace(",", ".") : value,
    )
    .refine((value) => /^\d{1,7}(\.\d{1,2})?$/.test(value), message);

const percent = (message: string) =>
  decimalText(message).refine((value) => Number(value) <= 100, message);

const integer = (min: number, max: number, message: string) =>
  z.coerce.number(message).int(message).min(min, message).max(max, message);

export const feePlanSchema = z.object({
  schoolId: z.uuid("Escolha a escola."),
  name,
  amount: decimalText("Informe o valor da mensalidade.").refine(
    (value) => Number(value) > 0,
    "O valor precisa ser maior que zero.",
  ),
  installments: integer(1, 12, "Informe de 1 a 12 mensalidades."),
  dueDay: integer(1, 28, "O vencimento vai do dia 1 ao 28."),
  finePercent: percent("Multa inválida."),
  interestPercent: percent("Juros inválidos."),
});

export const contractSchema = z
  .object({
    planId: z.uuid("Escolha o plano."),
    year: integer(2000, 2100, "Informe o ano."),
    firstMonth: integer(1, 12, "Informe o mês da primeira mensalidade."),
    discountPercent: percent("Desconto inválido."),
    discountReason: optionalText,
  })
  .refine((data) => Number(data.discountPercent) === 0 || data.discountReason, {
    message: "Informe o motivo do desconto ou da bolsa.",
    path: ["discountReason"],
  });

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Informe o mês no formato AAAA-MM.");

export const paymentSchema = z.object({
  eventId: z.string().min(1).max(100),
  tenantId: z.uuid(),
  chargeId: z.string().min(1).max(100),
  amount: decimalText("Valor inválido."),
  paidAt: z.iso.datetime(),
});
