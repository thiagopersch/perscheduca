import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DomainError } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { STATUS_LABELS } from "@/modules/assessment/calc";
import { getFamilyStudent } from "@/modules/family/service";

export const metadata: Metadata = { title: "Aluno" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export default async function Page({ params }: PageProps<"/familia/alunos/[studentId]">) {
  const actor = await requireActor(["FAMILY"]);
  const { studentId } = await params;
  const student = await getFamilyStudent(actor, studentId).catch((error: unknown) => {
    if (error instanceof DomainError) notFound();
    throw error;
  });

  return (
    <>
      <h1 className="text-xl font-semibold">{student.name}</h1>
      {student.cards.length === 0 && (
        <EmptyState title="Sem matrícula" description="O boletim aparece após a matrícula." />
      )}
      {student.cards.map((card) => {
        const { classGroup, id } = card.enrollment;
        return (
          <Card key={id}>
            <CardHeader>
              <CardTitle>
                Boletim {classGroup.academicYear.year} · {classGroup.name}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Frequência: {card.attendance ? `${card.attendance}%` : "sem chamadas"}
              </p>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <ul className="grid gap-2">
                {card.subjects.map((subject) => (
                  <li key={subject.id}>
                    <p className="font-medium">{subject.name}</p>
                    <p className="text-muted-foreground">
                      {subject.terms
                        .map((value, index) => `${index + 1}º: ${value ?? "-"}`)
                        .join(" · ")}
                      {" · "}
                      {STATUS_LABELS[subject.status]}
                    </p>
                  </li>
                ))}
              </ul>
              <a
                className="inline-flex min-h-11 items-center underline"
                href={`/api/documents/report-card/${id}`}
              >
                Boletim em PDF
              </a>
            </CardContent>
          </Card>
        );
      })}
      {student.occurrences.length > 0 && (
        <>
          <h2 className="font-semibold">Recados da escola</h2>
          <ul className="grid gap-2 text-sm">
            {student.occurrences.map((item) => (
              <li key={item.id}>
                <strong>{date.format(item.date)}</strong> · {item.description}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
