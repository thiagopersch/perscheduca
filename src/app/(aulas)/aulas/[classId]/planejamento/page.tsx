import type { Metadata } from "next";
import { savePlan } from "@/app/actions/pedagogy";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { today } from "@/lib/dates";
import { listPlans } from "@/modules/pedagogy/service";

export const metadata: Metadata = { title: "Planejamento" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export default async function Page({
  params,
  searchParams,
}: PageProps<"/aulas/[classId]/planejamento">) {
  const actor = await requireActor(["TEACHER", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const subjectId = String((await searchParams).disciplina ?? "");
  const { group, subject, plans } = await listPlans(actor, classId, subjectId);

  return (
    <>
      <h1 className="text-xl font-semibold">
        Planejamento · {group.name} · {subject.name}
      </h1>
      <RecordForm
        title="Planejar aula"
        submitLabel="Salvar planejamento"
        action={savePlan.bind(null, classId, subjectId)}
        defaultValues={{ date: today() }}
        fields={[
          { name: "date", label: "Data da aula", type: "date" },
          { name: "content", label: "O que será trabalhado", type: "textarea" },
        ]}
      />
      <ItemList
        items={plans.map((plan) => ({
          id: plan.id,
          title: date.format(plan.date),
          detail: plan.content,
        }))}
        empty={["Nada planejado", "Os planos de aula aparecem aqui."]}
      />
    </>
  );
}
