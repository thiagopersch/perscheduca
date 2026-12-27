import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireActor } from "@/lib/session";
import { can } from "@/modules/identity/permissions";
import { getDashboard } from "@/modules/pedagogy/service";

export const metadata: Metadata = { title: "Hoje" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const canInvite = can(actor.role, "invitations.manage");
  const groups = await getDashboard(actor);
  const pending = groups.filter(
    (group) => group.absences.length + group.lowGrades.length + group.late.length > 0,
  );

  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      {pending.length === 0 && (
        <EmptyState
          title="Nenhuma pendência"
          description="Faltas, médias baixas e diários atrasados aparecem aqui."
        />
      )}
      {pending.map((group) => (
        <Card key={group.id}>
          <CardHeader>
            <CardTitle>{group.name}</CardTitle>
            <p className="text-sm text-muted-foreground">{group.school}</p>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {group.late.length > 0 && (
              <details>
                <summary className="min-h-11 py-2 font-medium">
                  Diários atrasados: {group.late.length}
                </summary>
                <ul>
                  {group.late.slice(0, 30).map((item) => (
                    <li key={`${item.date}:${item.subject}`}>
                      {date.format(new Date(item.date))} · {item.subject}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {group.absences.length > 0 && (
              <details>
                <summary className="min-h-11 py-2 font-medium">
                  Frequência abaixo do mínimo: {group.absences.length}
                </summary>
                <ul>
                  {group.absences.map((student) => (
                    <li key={student.id}>
                      <Link className="underline" href={`/alunos/${student.id}`}>
                        {student.name}
                      </Link>{" "}
                      · {student.percent}%
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {group.lowGrades.length > 0 && (
              <details>
                <summary className="min-h-11 py-2 font-medium">
                  Médias abaixo do mínimo: {group.lowGrades.length}
                </summary>
                <ul>
                  {group.lowGrades.map((student) => (
                    <li key={student.id}>
                      <Link className="underline" href={`/alunos/${student.id}`}>
                        {student.name}
                      </Link>{" "}
                      · {student.count} média(s)
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </CardContent>
        </Card>
      ))}
      {canInvite && (
        <Button asChild variant="outline">
          <Link href="/gestao/convites">Convidar pessoas</Link>
        </Button>
      )}
    </>
  );
}
