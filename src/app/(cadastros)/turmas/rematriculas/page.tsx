import type { Metadata } from "next";
import { approveReenrollment, rejectReenrollment } from "@/app/actions/family";
import { ConfirmButton } from "@/components/confirm-button";
import { RecordForm } from "@/components/record-form";
import { EmptyState } from "@/components/states";
import { today } from "@/lib/dates";
import { requireActor } from "@/lib/session";
import { listReenrollments } from "@/modules/family/service";

export const metadata: Metadata = { title: "Rematrículas" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const requests = await listReenrollments(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Pedidos de rematrícula</h1>
      {requests.length === 0 && (
        <EmptyState title="Nenhum pedido" description="Os pedidos das famílias aparecem aqui." />
      )}
      {requests.map((request) => (
        <div key={request.id} className="grid gap-2">
          <RecordForm
            title={`${request.student.name} · ${request.year}`}
            submitLabel="Aprovar e matricular"
            action={approveReenrollment.bind(null, request.id)}
            defaultValues={{ effectiveOn: today() }}
            fields={[
              {
                name: "classGroupId",
                label: "Turma",
                type: "select",
                options: request.classes.map((group) => ({ value: group.id, label: group.name })),
              },
              { name: "effectiveOn", label: "Data da matrícula", type: "date" },
            ]}
          />
          <ConfirmButton
            action={rejectReenrollment.bind(null, request.id)}
            label="Recusar"
            title="Recusar o pedido?"
            description="A família pode pedir de novo."
          />
        </div>
      ))}
    </>
  );
}
