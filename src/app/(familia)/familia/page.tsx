import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { requireActor } from "@/lib/session";

export const metadata: Metadata = { title: "Hoje" };

export default async function Page() {
  await requireActor(["FAMILY"]);
  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      <EmptyState
        title="Nada novo por enquanto"
        description="Avisos e boletins dos seus alunos vão aparecer aqui."
      />
    </>
  );
}
