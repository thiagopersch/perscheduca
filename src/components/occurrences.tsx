import { addOccurrence } from "@/app/actions/pedagogy";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { today } from "@/lib/dates";
import { OCCURRENCE_KINDS } from "@/modules/pedagogy/schemas";

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export function Occurrences({
  studentId,
  items,
}: {
  studentId: string;
  items: {
    id: string;
    date: Date;
    kind: keyof typeof OCCURRENCE_KINDS;
    description: string;
    sharedWithFamily: boolean;
  }[];
}) {
  return (
    <>
      <ItemList
        items={items.map((item) => ({
          id: item.id,
          title: `${date.format(item.date)} · ${OCCURRENCE_KINDS[item.kind]}`,
          detail: `${item.description}${item.sharedWithFamily ? " (visível para a família)" : ""}`,
        }))}
        empty={["Nenhum registro", "Ocorrências e acompanhamentos aparecem aqui."]}
      />
      <RecordForm
        title="Novo registro"
        submitLabel="Registrar"
        action={addOccurrence.bind(null, studentId)}
        resetOnSuccess
        defaultValues={{ date: today(), kind: "INCIDENT", sharedWithFamily: "no" }}
        fields={[
          { name: "date", label: "Data", type: "date" },
          {
            name: "kind",
            label: "Tipo",
            type: "select",
            options: Object.entries(OCCURRENCE_KINDS).map(([value, label]) => ({ value, label })),
          },
          { name: "description", label: "Descrição", type: "textarea" },
          {
            name: "sharedWithFamily",
            label: "A família pode ver?",
            type: "select",
            options: [
              { value: "no", label: "Não" },
              { value: "yes", label: "Sim" },
            ],
          },
        ]}
      />
    </>
  );
}
