import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { RecordForm } from "@/components/record-form";
import { env } from "@/lib/env";
import { requireActor } from "@/lib/session";
import { can, ROLE_HOME } from "@/modules/identity/permissions";
import { getSettings } from "@/modules/settings/service";
import {
  generatePushKeysAction,
  saveEmailAction,
  savePaymentAction,
  saveStorageAction,
  testEmailAction,
  testStorageAction,
} from "./actions";

export const metadata: Metadata = { title: "Configurações" };

const keepHint = (saved: boolean) =>
  saved ? "Já há uma guardada. Deixe em branco para manter." : undefined;

export default async function Page() {
  const actor = await requireActor();
  if (!can(actor.role, "settings.manage")) redirect(ROLE_HOME[actor.role]);
  const { email, storage, push, payment } = await getSettings(actor);
  const webhookUrl = new URL("/api/webhooks/payments", env().BETTER_AUTH_URL).toString();

  return (
    <>
      <h1 className="text-xl font-semibold">Configurações</h1>
      <p className="text-sm text-muted-foreground">
        Senhas e chaves são guardadas criptografadas e não voltam a aparecer.
      </p>

      <h2 className="font-semibold">
        E-mail: {email.configured ? "configurado" : "não configurado"}
      </h2>
      <RecordForm
        title="Servidor de e-mail (SMTP)"
        action={saveEmailAction}
        submitLabel="Salvar e-mail"
        defaultValues={{
          host: email.host,
          port: email.port,
          secure: String(email.secure),
          user: email.user,
          from: email.from,
          password: "",
        }}
        fields={[
          { name: "host", label: "Servidor" },
          { name: "port", label: "Porta", type: "number" },
          {
            name: "secure",
            label: "Segurança",
            type: "select",
            options: [
              { value: "false", label: "STARTTLS ou sem criptografia (porta 587)" },
              { value: "true", label: "TLS direto (porta 465)" },
            ],
          },
          { name: "user", label: "Usuário (vazio se o servidor não pede)" },
          { name: "password", label: "Senha", type: "password", hint: keepHint(email.hasPassword) },
          { name: "from", label: "Remetente", hint: "Escola <nao-responda@seudominio.com.br>" },
        ]}
      />

      {email.configured && <ActionButton action={testEmailAction} label="Enviar e-mail de teste" />}

      <h2 className="font-semibold">
        Arquivos: {storage.configured ? "configurado" : "não configurado"}
      </h2>
      <RecordForm
        title="Armazenamento compatível com S3"
        action={saveStorageAction}
        submitLabel="Salvar armazenamento"
        defaultValues={{
          endpoint: storage.endpoint,
          region: storage.region,
          bucket: storage.bucket,
          accessKeyId: storage.accessKeyId,
          secretAccessKey: "",
        }}
        fields={[
          { name: "endpoint", label: "Endereço", type: "url" },
          { name: "region", label: "Região (opcional)", hint: "No Cloudflare R2, use auto." },
          { name: "bucket", label: "Bucket" },
          { name: "accessKeyId", label: "Identificador da chave" },
          {
            name: "secretAccessKey",
            label: "Chave secreta",
            type: "password",
            hint: keepHint(storage.configured),
          },
        ]}
      />

      {storage.configured && (
        <ActionButton action={testStorageAction} label="Testar armazenamento" />
      )}

      <h2 className="font-semibold">
        Avisos no celular: {push.publicKey ? "ativados" : "desativados"}
      </h2>
      <RecordForm
        title="Chaves de push"
        action={generatePushKeysAction}
        submitLabel="Gerar chaves novas"
        defaultValues={{ subject: push.subject }}
        confirmation={
          push.publicKey
            ? {
                title: "Gerar chaves novas?",
                description: "Quem já ativou os avisos vai precisar ativar de novo.",
              }
            : undefined
        }
        fields={[{ name: "subject", label: "Contato", hint: "mailto:contato@seudominio.com.br" }]}
      />

      <h2 className="font-semibold">
        Pagamento (simulado): {payment.configured ? "configurado" : "não configurado"}
      </h2>
      <p className="text-sm break-all text-muted-foreground">Endereço do webhook: {webhookUrl}</p>
      <RecordForm
        title="Segredo do webhook"
        action={savePaymentAction}
        submitLabel="Salvar segredo"
        defaultValues={{ webhookSecret: "" }}
        fields={[
          {
            name: "webhookSecret",
            label: "Segredo (32 caracteres ou mais)",
            type: "password",
          },
        ]}
      />
    </>
  );
}
