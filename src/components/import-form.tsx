"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ImportResult } from "@/lib/import-result";

export function ImportForm({
  schools,
  action,
  noun,
  listHref,
}: {
  schools: { id: string; name: string }[];
  action: (data: FormData) => Promise<ImportResult>;
  /* "alunos" ou "professores". */
  noun: string;
  listHref: string;
}) {
  const [schoolId, setSchoolId] = useState(schools.length === 1 ? (schools[0]?.id ?? "") : "");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();

  function send(confirm: boolean) {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    data.set("schoolId", schoolId);
    data.set("confirm", String(confirm));
    startTransition(async () => setResult(await action(data)));
  }

  const report = result?.ok ? result.report : null;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Planilha</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="school">Escola</Label>
            <select
              id="school"
              className="h-11 w-full rounded-lg border border-input bg-background px-3"
              value={schoolId}
              onChange={(event) => {
                setSchoolId(event.target.value);
                setResult(null);
              }}
            >
              <option value="">Escolha...</option>
              {schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="file">Arquivo .csv ou .xlsx</Label>
            <Input
              id="file"
              type="file"
              accept=".csv,.xlsx"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setResult(null);
              }}
            />
          </div>
          <Button onClick={() => send(false)} disabled={!file || !schoolId || pending}>
            {pending ? "Aguarde..." : "Conferir planilha"}
          </Button>
        </CardContent>
      </Card>

      {result && !result.ok && (
        <Alert variant="destructive">
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      )}

      {report?.imported && (
        <Alert role="status">
          <AlertDescription>
            {report.total} {noun} importados. <Link href={listHref}>Ver {noun}</Link>
          </AlertDescription>
        </Alert>
      )}

      {report && !report.imported && report.errorCount > 0 && (
        <>
          <Alert variant="destructive">
            <AlertDescription>
              {report.errorCount} problemas em {report.total} linhas. Nada foi gravado. Corrija a
              planilha e envie de novo.
            </AlertDescription>
          </Alert>
          <ul className="grid gap-1 text-sm" aria-label="Erros por linha">
            {report.errors.map((error, index) => (
              <li key={index}>
                Linha {error.line}: {error.message}
              </li>
            ))}
          </ul>
          {report.errorCount > report.errors.length && (
            <p className="text-sm text-muted-foreground">Mostrando os primeiros 100.</p>
          )}
        </>
      )}

      {report && !report.imported && report.errorCount === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              {report.total} {noun} prontos para importar
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ul className="grid gap-1 text-sm">
              {report.sample.map((row) => (
                <li key={row.line}>
                  {row.name}
                  {row.guardian && ` · responsável: ${row.guardian}`}
                </li>
              ))}
            </ul>
            {report.total > report.sample.length && (
              <p className="text-sm text-muted-foreground">
                Mostrando os {report.sample.length} primeiros.
              </p>
            )}
            <Button onClick={() => send(true)} disabled={pending}>
              {pending ? "Importando..." : "Confirmar importação"}
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}
