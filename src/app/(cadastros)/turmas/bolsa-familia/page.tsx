import type { Metadata } from "next";
import { EmptyState } from "@/components/states";
import { today } from "@/lib/dates";
import { requireActor } from "@/lib/session";
import { getAttendanceReport } from "@/modules/reports/service";

export const metadata: Metadata = { title: "Bolsa Família" };

export default async function Page({ searchParams }: PageProps<"/turmas/bolsa-familia">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const requested = String((await searchParams).mes ?? "");
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : today().slice(0, 7);
  const { rows } = await getAttendanceReport(actor, month);

  return (
    <>
      <h1 className="text-xl font-semibold">Frequência · Bolsa Família</h1>
      <p className="text-sm text-muted-foreground">
        Alunos com NIS e matrícula ativa. Mínimo: 60% aos 4 e 5 anos, 75% dos 6 aos 18.
      </p>
      <form className="flex items-end gap-2">
        <label className="grid gap-1 text-sm font-medium">
          Mês
          <input
            type="month"
            name="mes"
            defaultValue={month}
            className="h-11 rounded-md border bg-background px-3 text-base"
          />
        </label>
        <button type="submit" className="h-11 rounded-md border px-4 text-sm">
          Ver
        </button>
      </form>
      {rows.length === 0 ? (
        <EmptyState
          title="Nenhum aluno com NIS"
          description="Informe o NIS no cadastro do aluno para ele aparecer aqui."
        />
      ) : (
        <>
          <a
            className="inline-flex min-h-11 items-center underline"
            href={`/api/reports/attendance?mes=${month}`}
          >
            Baixar relatório (CSV)
          </a>
          <ul className="grid gap-2 text-sm">
            {rows.map((row) => (
              <li key={row.id}>
                <strong>{row.name}</strong> · {row.className} ·{" "}
                {row.percent ? `${row.percent}%` : "sem chamadas"}
                {row.below && <span className="text-destructive"> · abaixo do mínimo</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
