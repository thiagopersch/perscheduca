/* Regras de campo compartilhadas pelos formulários. Seguro para o navegador. */
import { z } from "zod";

export const name = z
  .string()
  .trim()
  .min(2, "Informe o nome.")
  .max(150, "Use no máximo 150 caracteres.");

export const optionalText = z
  .string()
  .trim()
  .max(150, "Use no máximo 150 caracteres.")
  .default("")
  .transform((value) => value || null);

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .default("")
  .refine((value) => !value || z.email().safeParse(value).success, "Informe um e-mail válido.")
  .transform((value) => value || null);

/* Data sem horário, gravada como meia-noite UTC. */
export const isoDate = z.iso
  .date("Informe a data.")
  .transform((value) => new Date(`${value}T00:00:00Z`));

export function isValidCpf(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  return [9, 10].every((size) => {
    const sum = [...digits.slice(0, size)].reduce(
      (total, digit, index) => total + Number(digit) * (size + 1 - index),
      0,
    );
    return ((sum * 10) % 11) % 10 === Number(digits[size]);
  });
}

/* CPF é opcional; quando informado, é gravado só com os dígitos. */
export const optionalCpf = z
  .string()
  .trim()
  .default("")
  .refine((value) => !value || isValidCpf(value), "CPF inválido.")
  .transform((value) => value.replace(/\D/g, "") || null);

/* NIS/PIS: 11 dígitos, o último conferido pelos pesos abaixo. */
export function isValidNis(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const weights = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
  const check = 11 - (sum % 11);
  return (check > 9 ? 0 : check) === Number(digits[10]);
}

export const optionalNis = z
  .string()
  .trim()
  .default("")
  .refine((value) => !value || isValidNis(value), "NIS inválido.")
  .transform((value) => value.replace(/\D/g, "") || null);
