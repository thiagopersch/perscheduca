import type { Metadata } from "next";
import { ImportForm } from "@/components/import-form";
import { requireActor } from "@/lib/session";
import { listSchools } from "@/modules/school/service";
import { importAction } from "./actions";

export const metadata: Metadata = { title: "Importar professores" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const schools = await listSchools(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Importar professores</h1>
      <p className="text-sm text-muted-foreground">
        Use o{" "}
        <a href="/modelo-importacao-professores.csv" download className="underline">
          modelo de planilha
        </a>
        . Várias disciplinas são separadas por ponto e vírgula. Nada é gravado antes de você
        confirmar.
      </p>
      <ImportForm
        schools={schools.map(({ id, name }) => ({ id, name }))}
        action={importAction}
        noun="professores"
        listHref="/gestao/professores"
      />
    </>
  );
}
