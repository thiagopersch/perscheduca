"use client";

import { useState } from "react";
import { saveFinalExam, saveRecovery, saveScore } from "@/app/actions/gradebook";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

export type GridColumn = { id: string; label: string };
export type GridRow = {
  enrollmentId: string;
  name: string;
  values: Record<string, string>;
  summary?: string | null;
};

/* Onde cada célula é gravada. */
export type GridTarget =
  | { kind: "scores"; classGroupId: string; subjectId: string; termId: string }
  | { kind: "exam"; subjectId: string };

function persist(target: GridTarget, enrollmentId: string, column: string, value: string) {
  if (target.kind === "exam") {
    return saveFinalExam({ subjectId: target.subjectId, enrollmentId, value });
  }
  if (column === "recovery") {
    const { classGroupId, subjectId, termId } = target;
    return saveRecovery(classGroupId, { termId, subjectId, enrollmentId, value });
  }
  return saveScore({ assessmentId: column, enrollmentId, value });
}

type Change = { enrollmentId: string; column: string; previous: string };

/* Grade tipo planilha: salva ao sair da célula, mostra o estado e permite desfazer. */
export function GradeGrid({
  target,
  columns,
  rows,
  summaryLabel,
  disabled,
}: {
  target: GridTarget;
  columns: GridColumn[];
  rows: GridRow[];
  summaryLabel: string;
  disabled?: boolean;
}) {
  const key = (enrollmentId: string, column: string) => `${enrollmentId}:${column}`;
  const initial = Object.fromEntries(
    rows.flatMap((row) =>
      columns.map((column) => [key(row.enrollmentId, column.id), row.values[column.id] ?? ""]),
    ),
  );
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [saved, setSaved] = useState<Record<string, string>>(initial);
  const [history, setHistory] = useState<Change[]>([]);
  const [status, setStatus] = useState<ActionResult | "saving" | null>(null);

  async function commit(enrollmentId: string, column: string, value: string) {
    setStatus("saving");
    const result = await persist(target, enrollmentId, column, value);
    setStatus(result);
    if (result.ok) setSaved((current) => ({ ...current, [key(enrollmentId, column)]: value }));
    return result.ok;
  }

  async function blur(enrollmentId: string, column: string) {
    const id = key(enrollmentId, column);
    const value = values[id] ?? "";
    const previous = saved[id] ?? "";
    if (value === previous) return;
    if (await commit(enrollmentId, column, value)) {
      setHistory((current) => [...current, { enrollmentId, column, previous }]);
    }
  }

  async function undo() {
    const last = history.at(-1);
    if (!last) return;
    setValues((current) => ({ ...current, [key(last.enrollmentId, last.column)]: last.previous }));
    if (await commit(last.enrollmentId, last.column, last.previous)) {
      setHistory((current) => current.slice(0, -1));
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <p
          role="status"
          className={status && status !== "saving" && !status.ok ? "text-destructive" : "text-sm"}
        >
          {status === "saving" ? "Salvando..." : status?.ok ? "Salvo" : status?.message}
        </p>
        <Button type="button" variant="outline" disabled={history.length === 0} onClick={undo}>
          Desfazer
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-2">
                Aluno
              </th>
              {columns.map((column) => (
                <th key={column.id} scope="col" className="p-2">
                  {column.label}
                </th>
              ))}
              <th scope="col" className="p-2">
                {summaryLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.enrollmentId} className="border-b">
                <th scope="row" className="min-w-32 p-2 text-left font-normal">
                  {row.name}
                </th>
                {columns.map((column) => {
                  const id = key(row.enrollmentId, column.id);
                  return (
                    <td key={column.id} className="p-1">
                      <Input
                        className="h-11 w-20"
                        inputMode="decimal"
                        aria-label={`${column.label} de ${row.name}`}
                        disabled={disabled}
                        value={values[id] ?? ""}
                        onChange={(event) =>
                          setValues((current) => ({ ...current, [id]: event.target.value }))
                        }
                        onBlur={() => blur(row.enrollmentId, column.id)}
                      />
                    </td>
                  );
                })}
                <td className="p-2 font-medium">{row.summary ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
