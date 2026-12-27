import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { today } from "@/lib/dates";
import { requireActor } from "@/lib/session";
import { getVacancies } from "@/modules/reports/service";

export const metadata: Metadata = { title: "Vagas" };

export default async function Page({ searchParams }: PageProps<"/turmas/vagas">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const requested = Number((await searchParams).ano);
  const year = requested >= 2000 && requested <= 2100 ? requested : Number(today().slice(0, 4));
  const schools = await getVacancies(actor, year);

  return (
    <>
      <h1 className="text-xl font-semibold">Vagas e transferências · {year}</h1>
      <p className="flex gap-4 text-sm">
        <Link className="underline" href={`/turmas/vagas?ano=${year - 1}`}>
          {year - 1}
        </Link>
        <Link className="underline" href={`/turmas/vagas?ano=${year + 1}`}>
          {year + 1}
        </Link>
      </p>
      {schools.length === 0 && (
        <EmptyState title="Nenhuma escola" description="As escolas da rede aparecem aqui." />
      )}
      {schools.map((school) => (
        <Card key={school.id}>
          <CardHeader>
            <CardTitle>{school.name}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {school.free} vaga(s) livre(s) · {school.enrolled} de {school.capacity} ocupadas ·{" "}
              {school.transferred} transferência(s)
            </p>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-1 text-sm">
              {school.classes.map((group) => (
                <li key={group.id}>
                  <Link className="underline" href={`/turmas/${group.id}`}>
                    {group.name}
                  </Link>{" "}
                  · {group.free} livre(s) de {group.capacity}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </>
  );
}
