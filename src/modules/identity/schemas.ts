import { z } from "zod";
import { Role } from "@/generated/prisma/enums";

export const MIN_PASSWORD_LENGTH = 12;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Informe um e-mail válido."));

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  .max(128, "Use no máximo 128 caracteres.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe a senha."),
});

export const recoverSchema = z.object({ email: emailSchema });

export const resetSchema = z
  .object({ password: passwordSchema, confirmation: z.string() })
  .refine((data) => data.password === data.confirmation, {
    path: ["confirmation"],
    message: "As senhas não conferem.",
  });

export const inviteSchema = z
  .object({
    email: emailSchema,
    role: z.enum(Role, "Escolha um perfil."),
    schoolIds: z.array(z.uuid()).default([]),
  })
  .refine(
    (data) => !["SCHOOL_MANAGEMENT", "SECRETARY"].includes(data.role) || data.schoolIds.length > 0,
    { path: ["schoolIds"], message: "Escolha pelo menos uma escola." },
  );

export const invitationIdSchema = z.object({ id: z.uuid() });

export const membershipIdSchema = z.object({ membershipId: z.uuid() });

export const newAccountSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome completo.").max(120, "Nome muito longo."),
  password: passwordSchema,
});

export type LoginInput = z.input<typeof loginSchema>;
export type RecoverInput = z.input<typeof recoverSchema>;
export type ResetInput = z.input<typeof resetSchema>;
export type InviteInput = z.input<typeof inviteSchema>;
export type NewAccountInput = z.input<typeof newAccountSchema>;

export const membershipSchoolSchema = z.object({ membershipId: z.uuid(), schoolId: z.uuid() });
