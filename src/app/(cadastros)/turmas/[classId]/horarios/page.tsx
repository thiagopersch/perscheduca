import type { Metadata } from "next";
import { removeSlot, saveSlot } from "@/app/actions/pedagogy";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireActor } from "@/lib/session";
import { WEEKDAYS } from "@/modules/pedagogy/schemas";
import { getTimetable } from "@/modules/pedagogy/service";

export const metadata: Metadata = { title: "Horários" };

const dayName = (weekday: number) => WEEKDAYS[String(weekday) as keyof typeof WEEKDAYS];

export default async function Page({ params }: PageProps<"/turmas/[classId]/horarios">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const { group, slots, subjects, conflicts } = await getTimetable(actor, classId);

  return (
    <>
      <h1 className="text-xl font-semibold">Horários · {group.name}</h1>
      {conflicts.map((item) => (
        <Alert key={`${item.weekday}:${item.period}:${item.className}`} variant="destructive">
          <AlertDescription>
            Conflito: {item.teacher} também está na turma {item.className} em{" "}
            {dayName(item.weekday)}, {item.period}ª aula.
          </AlertDescription>
        </Alert>
      ))}
      <ItemList
        items={slots.map((slot) => ({
          id: slot.id,
          title: `${dayName(slot.weekday)} · ${slot.period}ª aula`,
          detail: slot.subject.name,
          action: (
            <ConfirmButton
              action={removeSlot.bind(null, slot.id)}
              label="Remover"
              title="Remover horário?"
              description="A aula sai da grade da turma."
            />
          ),
        }))}
        empty={["Grade vazia", "Inclua as aulas da semana."]}
      />
      <RecordForm
        title="Incluir aula na grade"
        submitLabel="Salvar horário"
        action={saveSlot.bind(null, classId)}
        fields={[
          {
            name: "weekday",
            label: "Dia",
            type: "select",
            options: Object.entries(WEEKDAYS).map(([value, label]) => ({ value, label })),
          },
          { name: "period", label: "Qual aula do dia (1 a 12)", type: "number" },
          {
            name: "subjectId",
            label: "Disciplina",
            type: "select",
            options: subjects.map((subject) => ({ value: subject.id, label: subject.name })),
          },
        ]}
      />
    </>
  );
}
