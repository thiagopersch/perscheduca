import "server-only";
import nodemailer from "nodemailer";
import { getMailConfig } from "@/modules/settings/service";

/* Cada rede envia pelo próprio servidor, configurado em Configurações. */
async function send(tenantId: string, to: string, subject: string, text: string) {
  const config = await getMailConfig(tenantId);
  if (!config) throw new Error("E-mail não configurado para a rede.");
  const { from, ...server } = config;
  const limits = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };
  await nodemailer.createTransport({ ...server, ...limits }).sendMail({ from, to, subject, text });
}

export function sendInvitationEmail(data: {
  tenantId: string;
  to: string;
  tenantName: string;
  roleLabel: string;
  url: string;
  days: number;
}) {
  return send(
    data.tenantId,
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

export function sendPasswordResetEmail(data: { tenantId: string; to: string; url: string }) {
  return send(
    data.tenantId,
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

export function sendAnnouncementEmail(data: {
  tenantId: string;
  to: string;
  schoolName: string;
  url: string;
}) {
  return send(
    data.tenantId,
    data.to,
    `Novo comunicado de ${data.schoolName}`,
    [`${data.schoolName} publicou um comunicado.`, "", `Leia em: ${data.url}`].join("\n"),
  );
}

export function sendTestEmail(data: { tenantId: string; to: string }) {
  return send(
    data.tenantId,
    data.to,
    "Teste de e-mail",
    "O envio de e-mail da sua rede está funcionando.",
  );
}
