import type { Metadata } from "next";
import { closePeriod, reopenPeriod } from "@/app/actions/gradebook";
import { ConfirmButton } from "@/components/confirm-button";
import { RecordForm } from "@/components/record-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireActor } from "@/lib/session";
import { listPeriods } from "@/modules/assessment/service";

export const metadata: Metadata = { title: "Períodos" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function Page({ params }: PageProps<"/turmas/[classId]/periodos">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const { group, terms } = await listPeriods(actor, classId);

  return (
    <>
      <h1 className="text-xl font-semibold">Períodos · {group.name}</h1>
      {terms.map((term) => (
        <div key={term.id} className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>
                {term.number}º período · {term.closed ? "Fechado" : "Aberto"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid justify-items-start gap-2 text-sm">
              {term.reopenings.map((item) => (
                <p key={item.id}>
                  Reaberto em {date.format(item.createdAt)}: {item.reason}
                </p>
              ))}
              {!term.closed && (
                <ConfirmButton
                  action={closePeriod.bind(null, classId, term.id)}
                  label="Fechar período"
                  title="Fechar este período?"
                  description="Chamada e notas ficam travadas e as médias são registradas."
                />
              )}
            </CardContent>
          </Card>
          {term.closed && (
            <RecordForm
              title={`Reabrir o ${term.number}º período`}
              submitLabel="Reabrir"
              action={reopenPeriod.bind(null, classId, term.id)}
              fields={[{ name: "reason", label: "Motivo" }]}
            />
          )}
        </div>
      ))}
    </>
  );
}
