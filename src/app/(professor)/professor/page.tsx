import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { OfflineSync } from "@/components/offline-sync";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireActor } from "@/lib/session";
import { listMyAssignments } from "@/modules/academic/service";

export const metadata: Metadata = { title: "Hoje" };

export default async function Page() {
  const actor = await requireActor(["TEACHER"]);
  const assignments = await listMyAssignments(actor);
  /* Série com chamada por dia tem uma chamada só para a turma. */
  const cards = assignments.map(({ classGroup, subject }) => {
    const daily = classGroup.gradeLevel.attendanceMode === "DAILY";
    const query = `?disciplina=${subject.id}`;
    return {
      key: `${classGroup.id}:${subject.id}`,
      title: `${classGroup.name} · ${subject.name}`,
      school: classGroup.academicYear.school.name,
      roll: `/aulas/${classGroup.id}/chamada${daily ? "" : query}`,
      grades: `/aulas/${classGroup.id}/notas${query}`,
      plan: `/aulas/${classGroup.id}/planejamento${query}`,
      occurrences: `/aulas/${classGroup.id}/ocorrencias`,
    };
  });

  return (
    <OfflineSync userId={actor.userId} precache={["/professor", ...cards.map((card) => card.roll)]}>
      <h1 className="text-xl font-semibold">Hoje</h1>
      {cards.length === 0 && (
        <EmptyState
          title="Nenhuma turma atribuída"
          description="Peça à direção para atribuir suas aulas, usando o mesmo e-mail do seu acesso."
        />
      )}
      {cards.map((card) => (
        <Card key={card.key}>
          <CardHeader>
            <CardTitle>{card.title}</CardTitle>
            <p className="text-sm text-muted-foreground">{card.school}</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <Button asChild className="h-12">
              <Link href={card.roll}>Chamada</Link>
            </Button>
            <Button asChild variant="outline" className="h-12">
              <Link href={card.grades}>Notas</Link>
            </Button>
            <Button asChild variant="outline" className="h-12">
              <Link href={card.plan}>Planejamento</Link>
            </Button>
            <Button asChild variant="outline" className="h-12">
              <Link href={card.occurrences}>Ocorrências</Link>
            </Button>
          </CardContent>
        </Card>
      ))}
    </OfflineSync>
  );
}
