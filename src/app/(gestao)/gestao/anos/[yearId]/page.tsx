import type { Metadata } from "next";
import {
  addCalendarDay,
  removeCalendarDay,
  removeCurriculumItem,
  saveCurriculumItem,
  saveTerms,
} from "@/app/actions/registrations";
import { saveAssessmentRules } from "@/app/actions/gradebook";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireActor } from "@/lib/session";
import { getCatalog, listCurriculum } from "@/modules/academic/service";
import { MIN_SCHOOL_DAYS } from "@/modules/school/calendar";
import { getAcademicYear } from "@/modules/school/service";

export const metadata: Metadata = { title: "Ano letivo" };

const DAY_KINDS = {
  HOLIDAY: "Feriado",
  RECESS: "Recesso",
  EXTRA_SCHOOL_DAY: "Dia letivo extra",
} as const;

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const iso = (value: Date) => value.toISOString().slice(0, 10);

export default async function Page({ params }: PageProps<"/gestao/anos/[yearId]">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { yearId } = await params;
  const year = await getAcademicYear(actor, yearId);
  const curriculum = await listCurriculum(actor, yearId);
  const { courses, subjects } = await getCatalog(actor);
  const termName = year.termScheme === "BIMESTER" ? "bimestre" : "trimestre";

  return (
    <>
      <h1 className="text-xl font-semibold">
        {year.year} · {year.school.name}
      </h1>
      <Alert variant={year.schoolDays < MIN_SCHOOL_DAYS ? "destructive" : "default"}>
        <AlertDescription>
          {year.schoolDays} dias letivos no calendário.
          {year.schoolDays < MIN_SCHOOL_DAYS && ` O mínimo é ${MIN_SCHOOL_DAYS}.`}
        </AlertDescription>
      </Alert>

      <RecordForm
        title="Períodos"
        submitLabel="Salvar períodos"
        action={saveTerms.bind(null, year.id)}
        defaultValues={{
          terms: Array.from({ length: year.termCount }, (_, index) => {
            const term = year.terms[index];
            return {
              startsOn: term ? iso(term.startsOn) : "",
              endsOn: term ? iso(term.endsOn) : "",
            };
          }),
        }}
        fields={Array.from({ length: year.termCount }, (_, index) => [
          {
            name: `terms.${index}.startsOn`,
            label: `Início do ${index + 1}º ${termName}`,
            type: "date" as const,
          },
          {
            name: `terms.${index}.endsOn`,
            label: `Fim do ${index + 1}º ${termName}`,
            type: "date" as const,
          },
        ]).flat()}
      />

      <RecordForm
        title="Regras de aprovação"
        submitLabel="Salvar regras"
        action={saveAssessmentRules.bind(null, year.id)}
        defaultValues={{
          passingAverage: Number(year.passingAverage),
          minimumAttendance: year.minimumAttendance,
          examPassingAverage: Number(year.examPassingAverage),
        }}
        fields={[
          { name: "passingAverage", label: "Média mínima (0 a 10)", type: "number" },
          { name: "minimumAttendance", label: "Frequência mínima (%)", type: "number" },
          { name: "examPassingAverage", label: "Média mínima após o exame", type: "number" },
        ]}
      />

      <h2 className="font-semibold">Feriados, recessos e dias extras</h2>
      <ItemList
        items={year.days.map((day) => ({
          id: day.id,
          title: `${date.format(day.date)} · ${day.description}`,
          detail: DAY_KINDS[day.kind],
          action: (
            <ConfirmButton
              action={removeCalendarDay.bind(null, day.id)}
              label="Remover"
              title="Remover esta data?"
              description="A contagem de dias letivos será refeita."
            />
          ),
        }))}
        empty={["Nenhuma exceção", "Todo dia útil dentro dos períodos está contando como letivo."]}
      />
      <RecordForm
        title="Incluir data"
        submitLabel="Incluir data"
        action={addCalendarDay.bind(null, year.id)}
        resetOnSuccess
        fields={[
          { name: "date", label: "Data", type: "date" },
          {
            name: "kind",
            label: "Tipo",
            type: "select",
            options: Object.entries(DAY_KINDS).map(([value, label]) => ({ value, label })),
          },
          { name: "description", label: "Descrição" },
        ]}
      />

      <h2 className="font-semibold">Matriz curricular</h2>
      <ItemList
        items={curriculum.map((item) => ({
          id: item.id,
          title: `${item.gradeLevel.name} · ${item.subject.name}`,
          detail: `${item.annualHours} horas no ano`,
          action: (
            <ConfirmButton
              action={removeCurriculumItem.bind(null, item.id)}
              label="Remover"
              title="Remover da matriz?"
              description="A disciplina deixa de fazer parte desta série neste ano."
            />
          ),
        }))}
        empty={["Matriz vazia", "Inclua as disciplinas de cada série abaixo."]}
      />
      <RecordForm
        title="Incluir na matriz"
        submitLabel="Salvar na matriz"
        action={saveCurriculumItem.bind(null, year.id)}
        fields={[
          {
            name: "gradeLevelId",
            label: "Série",
            type: "select",
            options: courses.flatMap((course) =>
              course.gradeLevels.map((grade) => ({
                value: grade.id,
                label: `${course.name} · ${grade.name}`,
              })),
            ),
          },
          {
            name: "subjectId",
            label: "Disciplina",
            type: "select",
            options: subjects.map((subject) => ({ value: subject.id, label: subject.name })),
          },
          { name: "annualHours", label: "Carga horária anual", type: "number" },
        ]}
      />
    </>
  );
}
