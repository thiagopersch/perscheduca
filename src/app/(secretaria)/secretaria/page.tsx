import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { requireActor } from "@/lib/session";

export const metadata: Metadata = { title: "Hoje" };

export default async function Page() {
  await requireActor(["SECRETARY"]);
  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      <EmptyState
        title="Nenhuma tarefa para hoje"
        description="Matrículas e documentos pendentes vão aparecer aqui."
      />
    </>
  );
}
