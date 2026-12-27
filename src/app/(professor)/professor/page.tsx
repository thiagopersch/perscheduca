import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { requireActor } from "@/lib/session";

export const metadata: Metadata = { title: "Hoje" };

export default async function Page() {
  await requireActor(["TEACHER"]);
  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      <EmptyState
        title="Nenhuma aula para hoje"
        description="Suas turmas e chamadas vão aparecer aqui quando as aulas forem atribuídas."
      />
    </>
  );
}
