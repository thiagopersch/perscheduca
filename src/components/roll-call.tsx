"use client";

import { useEffect, useState } from "react";
import { TextField } from "@/components/forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { enqueue, findQueued, flushQueue, rollId } from "@/lib/offline-queue";

type Props = {
  userId: string;
  classGroupId: string;
  subjectId: string | null;
  date: string;
  periods: number;
  content: string;
  daily: boolean;
  recorded: boolean;
  students: { enrollmentId: string; name: string; present: boolean }[];
};

export function RollCall(props: Props) {
  const { userId, classGroupId, subjectId, date, students } = props;
  const [absent, setAbsent] = useState(
    () => new Set(students.filter((s) => !s.present).map((s) => s.enrollmentId)),
  );
  const [periods, setPeriods] = useState(props.periods);
  const [content, setContent] = useState(props.content);
  const [status, setStatus] = useState(props.recorded ? "Chamada já registrada." : "");
  const [saving, setSaving] = useState(false);
  const id = rollId({ classGroupId, subjectId, date });

  /* A tela guardada no aparelho pode ser mais antiga que a fila. */
  useEffect(() => {
    void findQueued(id).then((item) => {
      if (!item || item.userId !== userId) return;
      setAbsent(new Set(item.body.absentIds));
      setPeriods(Number(item.body.periods));
      setContent(item.body.content ?? "");
      setStatus("Salva no aparelho, aguardando envio.");
    });
  }, [id, userId]);

  async function save() {
    setSaving(true);
    const body = {
      classGroupId,
      subjectId,
      date,
      periods,
      content,
      absentIds: [...absent],
      key: crypto.randomUUID(),
    };
    await enqueue({ id, userId, body });
    await flushQueue(userId);
    const left = await findQueued(id);
    setStatus(
      !left
        ? "Chamada salva."
        : left.error
          ? left.error
          : "Sem conexão: salva no aparelho e enviada quando a conexão voltar.",
    );
    setSaving(false);
  }

  const toggle = (enrollmentId: string) =>
    setAbsent((current) => {
      const next = new Set(current);
      if (!next.delete(enrollmentId)) next.add(enrollmentId);
      return next;
    });

  return (
    <div className="grid gap-4">
      {!props.daily && (
        <TextField
          id="periods"
          label="Aulas neste dia"
          type="number"
          min={1}
          max={10}
          value={periods}
          onChange={(event) => setPeriods(Number(event.target.value))}
        />
      )}
      <p className="text-sm text-muted-foreground">
        Todos começam presentes. Toque em quem faltou.
      </p>
      <ul className="grid gap-2">
        {students.map((student) => {
          const missing = absent.has(student.enrollmentId);
          return (
            <li key={student.enrollmentId}>
              <Button
                type="button"
                variant={missing ? "destructive" : "outline"}
                aria-pressed={missing}
                className="h-12 w-full justify-between"
                onClick={() => toggle(student.enrollmentId)}
              >
                <span className="truncate">{student.name}</span>
                <span>{missing ? "Faltou" : "Presente"}</span>
              </Button>
            </li>
          );
        })}
      </ul>
      <label className="grid gap-2 text-sm font-medium">
        Conteúdo da aula
        <textarea
          className="min-h-24 rounded-md border bg-background p-3 text-base font-normal"
          maxLength={4000}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
      </label>
      <div className="sticky bottom-0 grid gap-2 bg-background py-3">
        {status && (
          <Alert role="status">
            <AlertDescription>{status}</AlertDescription>
          </Alert>
        )}
        <Button type="button" className="h-12" disabled={saving} onClick={save}>
          {saving
            ? "Salvando..."
            : `Salvar chamada · ${students.length - absent.size} presentes, ${absent.size} faltas`}
        </Button>
      </div>
    </div>
  );
}
