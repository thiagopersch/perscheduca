import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAssessment, removeAssessment } from "@/app/actions/gradebook";
import { ConfirmButton } from "@/components/confirm-button";
import { GradeGrid } from "@/components/grade-grid";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/session";
import { getGradebook, listExamCandidates } from "@/modules/assessment/service";

export const metadata: Metadata = { title: "Notas" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export default async function Page({ params, searchParams }: PageProps<"/aulas/[classId]/notas">) {
  const actor = await requireActor(["TEACHER", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const { disciplina, periodo } = await searchParams;
  if (typeof disciplina !== "string") notFound();
  const book = await getGradebook(
    actor,
    classId,
    disciplina,
    typeof periodo === "string" ? periodo : undefined,
  );
  const exam = await listExamCandidates(actor, classId, disciplina);
  const { term, closed } = book;

  return (
    <>
      <h1 className="text-xl font-semibold">
        Notas · {book.group.name} · {book.subject.name}
      </h1>
      <nav aria-label="Períodos" className="flex flex-wrap gap-2">
        {book.terms.map((item) => (
          <Button key={item.id} asChild variant={item.id === term.id ? "secondary" : "ghost"}>
            <Link href={`/aulas/${classId}/notas?disciplina=${disciplina}&periodo=${item.id}`}>
              {item.number}º período
            </Link>
          </Button>
        ))}
      </nav>
      {closed && (
        <p role="status" className="text-sm text-muted-foreground">
          Período fechado. Só a reabertura pela direção permite alterar.
        </p>
      )}

      {book.assessments.length === 0 ? (
        <EmptyState title="Nenhuma avaliação" description="Crie a primeira avaliação abaixo." />
      ) : (
        <GradeGrid
          key={term.id + book.assessments.map((item) => item.id).join()}
          target={{ kind: "scores", classGroupId: classId, subjectId: disciplina, termId: term.id }}
          disabled={closed}
          summaryLabel="Média"
          columns={[
            ...book.assessments.map((item) => ({
              id: item.id,
              label: `${item.name} (peso ${item.weight.toString()})`,
            })),
            { id: "recovery", label: "Recuperação" },
          ]}
          rows={book.students.map((student) => ({
            enrollmentId: student.enrollmentId,
            name: student.name,
            values: { ...student.scores, recovery: student.recovery },
            summary: student.average,
          }))}
        />
      )}

      {exam.length > 0 && (
        <>
          <h2 className="font-semibold">Exame final</h2>
          <GradeGrid
            target={{ kind: "exam", subjectId: disciplina }}
            summaryLabel="Média anual"
            columns={[{ id: "exam", label: "Exame" }]}
            rows={exam.map((student) => ({
              enrollmentId: student.enrollmentId,
              name: student.name,
              values: { exam: student.exam },
              summary: student.annual,
            }))}
          />
        </>
      )}

      <h2 className="font-semibold">Avaliações</h2>
      <ItemList
        items={book.assessments.map((item) => ({
          id: item.id,
          title: item.name,
          detail: `${date.format(item.date)} · peso ${item.weight.toString()}`,
          action: !closed && (
            <ConfirmButton
              action={removeAssessment.bind(null, item.id)}
              label="Remover"
              title="Remover avaliação?"
              description="As notas lançadas nela são apagadas."
            />
          ),
        }))}
        empty={["Sem avaliações", "A média do período usa o peso de cada uma."]}
      />
      {!closed && (
        <RecordForm
          title="Nova avaliação"
          submitLabel="Criar avaliação"
          action={createAssessment.bind(null, classId, disciplina, term.id)}
          resetOnSuccess
          fields={[
            { name: "name", label: "Nome" },
            { name: "date", label: "Data", type: "date" },
            { name: "weight", label: "Peso", type: "number" },
          ]}
        />
      )}
    </>
  );
}
