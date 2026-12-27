import type { Metadata } from "next";
import { RollCall } from "@/components/roll-call";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { today } from "@/lib/dates";
import { DomainError } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { getRoll } from "@/modules/attendance/service";

export const metadata: Metadata = { title: "Chamada" };

export default async function Page({
  params,
  searchParams,
}: PageProps<"/aulas/[classId]/chamada">) {
  const actor = await requireActor(["TEACHER", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const search = await searchParams;
  const subjectId = typeof search.disciplina === "string" ? search.disciplina : null;
  const date = typeof search.data === "string" ? search.data : today();

  let roll: Awaited<ReturnType<typeof getRoll>> | null = null;
  let problem = "";
  try {
    roll = await getRoll(actor, { classGroupId: classId, subjectId, date });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    problem = error.message;
  }

  return (
    <>
      <h1 className="text-xl font-semibold">Chamada{roll && ` · ${roll.className}`}</h1>
      <form className="flex gap-2">
        {subjectId && <input type="hidden" name="disciplina" value={subjectId} />}
        <Input type="date" name="data" defaultValue={date} aria-label="Data da chamada" />
        <Button type="submit" variant="secondary">
          Ver dia
        </Button>
      </form>
      {!roll ? (
        <EmptyState title="Não há chamada para este dia" description={problem} />
      ) : roll.closed ? (
        <EmptyState
          title="Período fechado"
          description="Para alterar a chamada, a direção precisa reabrir o período."
        />
      ) : roll.students.length === 0 ? (
        <EmptyState title="Turma sem alunos" description="Nenhum aluno estava na turma no dia." />
      ) : (
        <RollCall
          key={`${subjectId}:${date}`}
          userId={actor.userId}
          classGroupId={classId}
          subjectId={roll.daily ? null : subjectId}
          date={date}
          periods={roll.periods}
          content={roll.content}
          daily={roll.daily}
          recorded={roll.recorded}
          students={roll.students.map(({ enrollmentId, name, present }) => ({
            enrollmentId,
            name,
            present,
          }))}
        />
      )}
    </>
  );
}
