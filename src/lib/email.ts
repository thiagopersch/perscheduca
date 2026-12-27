import "server-only";
import nodemailer from "nodemailer";
import { env } from "@/lib/env";

async function send(to: string, subject: string, text: string) {
  const transport = nodemailer.createTransport(env().SMTP_URL);
  await transport.sendMail({ from: env().MAIL_FROM, to, subject, text });
}

export function sendInvitationEmail(data: {
  to: string;
  tenantName: string;
  roleLabel: string;
  url: string;
  days: number;
}) {
  return send(
    data.to,
    `Convite para ${data.tenantName}`,
    [
      `Você foi convidado para ${data.tenantName} com o perfil "${data.roleLabel}".`,
      "",
      `Aceite o convite: ${data.url}`,
      "",
      `O link vale por ${data.days} dias e só pode ser usado uma vez.`,
    ].join("\n"),
  );
}

export function sendPasswordResetEmail(data: { to: string; url: string }) {
  return send(
    data.to,
    "Redefinição de senha",
    [
      "Recebemos um pedido para redefinir a sua senha.",
      "",
      `Crie uma nova senha: ${data.url}`,
      "",
      "O link vale por 1 hora. Se não foi você, ignore esta mensagem.",
    ].join("\n"),
  );
}

export function sendAnnouncementEmail(data: { to: string; schoolName: string; url: string }) {
  return send(
    data.to,
    `Novo comunicado de ${data.schoolName}`,
    [`${data.schoolName} publicou um comunicado.`, "", `Leia em: ${data.url}`].join("\n"),
  );
}
