import { anonymizeStudent, recordConsent } from "@/app/actions/privacy";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import type { Actor } from "@/lib/authorization";
import { can } from "@/modules/identity/permissions";
import { CONSENT_PURPOSES } from "@/modules/privacy/schemas";
import { listConsents } from "@/modules/privacy/service";

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });

export async function StudentPrivacy({
  actor,
  studentId,
  guardians,
}: {
  actor: Actor;
  studentId: string;
  guardians: { id: string; name: string }[];
}) {
  const consents = await listConsents(actor, studentId);

  return (
    <>
      <h2 className="font-semibold">Consentimentos (LGPD)</h2>
      <ItemList
        items={consents.map((consent) => ({
          id: consent.id,
          title: `${CONSENT_PURPOSES[consent.purpose]}: ${consent.granted ? "autorizado" : "não autorizado"}`,
          detail: `${consent.guardianName} · ${date.format(consent.createdAt)}`,
        }))}
        empty={["Nenhuma resposta registrada", "Sem registro, considere não autorizado."]}
      />
      {guardians.length > 0 && (
        <RecordForm
          title="Registrar resposta do responsável"
          submitLabel="Registrar"
          action={recordConsent.bind(null, studentId)}
          resetOnSuccess
          fields={[
            {
              name: "guardianId",
              label: "Responsável",
              type: "select",
              options: guardians.map((guardian) => ({ value: guardian.id, label: guardian.name })),
            },
            {
              name: "purpose",
              label: "Finalidade",
              type: "select",
              options: Object.entries(CONSENT_PURPOSES).map(([value, label]) => ({ value, label })),
            },
            {
              name: "granted",
              label: "Resposta",
              type: "select",
              options: [
                { value: "yes", label: "Autoriza" },
                { value: "no", label: "Não autoriza" },
              ],
            },
          ]}
        />
      )}
      {can(actor.role, "lgpd.export") && (
        <p>
          <a className="underline" href={`/api/students/${studentId}/export`}>
            Exportar os dados do aluno (JSON)
          </a>
        </p>
      )}
      {can(actor.role, "lgpd.anonymize") && (
        <ConfirmButton
          action={anonymizeStudent.bind(null, studentId)}
          label="Anonimizar"
          title="Anonimizar os dados?"
          description="Não dá para desfazer. Sem matrícula nem contrato, apaga tudo o que identifica o aluno. Com histórico, apaga só o contato e os responsáveis que não têm outro aluno."
        />
      )}
    </>
  );
}
