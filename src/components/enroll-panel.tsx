"use client";

import { useState, useTransition } from "react";
import { enrollStudents, findTransferredStudent } from "@/app/actions/registrations";
import { Feedback, TextField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult } from "@/lib/action-result";

type Candidate = { id: string; name: string };
type Found = { id: string; name: string; birthDate: Date };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

/* Enturmação em lote e recebimento de aluno transferido. */
export function EnrollPanel({
  classGroupId,
  candidates,
}: {
  classGroupId: string;
  candidates: Candidate[];
}) {
  const [effectiveOn, setEffectiveOn] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function enroll(studentIds: string[]) {
    startTransition(async () => {
      const response = await enrollStudents({ classGroupId, studentIds, effectiveOn });
      setResult(response);
      if (response.ok) {
        setSelected([]);
        setFound(null);
        setCode("");
      }
    });
  }

  function lookup() {
    startTransition(async () => {
      const response = await findTransferredStudent({ document: code });
      if (!response.ok) return setResult(response);
      setFound(response.student);
      setResult(
        response.student
          ? null
          : { ok: false, message: "Nenhum aluno liberado por transferência com esse dado." },
      );
    });
  }

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Matricular</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Feedback result={result} />
        <TextField
          id="effectiveOn"
          label="Data da matrícula"
          type="date"
          value={effectiveOn}
          onChange={(event) => setEffectiveOn(event.target.value)}
        />
        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum aluno desta escola está sem turma neste ano.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {selected.length} de {candidates.length} selecionados
              </p>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  setSelected(selected.length ? [] : candidates.map((student) => student.id))
                }
              >
                {selected.length ? "Limpar seleção" : "Selecionar todos"}
              </Button>
            </div>
            <ul className="grid max-h-80 overflow-y-auto">
              {candidates.map((student) => (
                <li key={student.id}>
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={selected.includes(student.id)}
                      onChange={() => toggle(student.id)}
                    />
                    {student.name}
                  </label>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              disabled={pending || !effectiveOn || selected.length === 0}
              onClick={() => enroll(selected)}
            >
              {pending ? "Aguarde..." : "Matricular selecionados"}
            </Button>
          </>
        )}

        <div className="grid gap-3 border-t pt-4">
          <TextField
            id="transferred"
            label="Receber transferido: CPF ou código"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setFound(null);
            }}
          />
          <Button type="button" variant="outline" disabled={pending || !code} onClick={lookup}>
            Procurar
          </Button>
          {found && (
            <>
              <p>
                {found.name} · nascimento em {date.format(found.birthDate)}
              </p>
              <Button
                type="button"
                disabled={pending || !effectiveOn}
                onClick={() => enroll([found.id])}
              >
                Matricular este aluno
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
