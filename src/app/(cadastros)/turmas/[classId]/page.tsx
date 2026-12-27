import type { Metadata } from "next";
import Link from "next/link";
import { requestBatch } from "@/app/actions/gradebook";
import { assignTeacher, unassignTeacher, updateClassGroup } from "@/app/actions/registrations";
import { ActionButton } from "@/components/action-button";
import { removeClassGroup } from "@/app/actions/records";
import { ConfirmButton } from "@/components/confirm-button";
import { RemoveButton } from "@/components/removal";
import { EnrollPanel } from "@/components/enroll-panel";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/session";
import { SHIFTS } from "@/modules/academic/schemas";
import { getClassGroup } from "@/modules/academic/service";
import { listBatches } from "@/modules/documents/service";
import { listCandidates } from "@/modules/enrollment/service";
import { can } from "@/modules/identity/permissions";

export const metadata: Metadata = { title: "Turma" };

const stamp = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export default async function Page({ params, searchParams }: PageProps<"/turmas/[classId]">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const { classId } = await params;
  const { anterior } = await searchParams;
  const previousClassId = typeof anterior === "string" ? anterior : undefined;
  const group = await getClassGroup(actor, classId);
  const { students, previousClasses } = await listCandidates(actor, classId, { previousClassId });
  const canConfigure = can(actor.role, "school.configure");
  const batches = await listBatches(actor, classId);

  return (
    <>
      <h1 className="text-xl font-semibold">
        {group.name} · {group.academicYear.year}
      </h1>
      <p className="text-sm text-muted-foreground">
        {group.academicYear.school.name} · {group.gradeLevel.name} · {SHIFTS[group.shift]} ·{" "}
        {group.enrollments.length} de {group.capacity} vagas ocupadas
        {group.roomId &&
          ` · sala ${group.rooms.find((room) => room.id === group.roomId)?.name ?? "inativa"}`}
      </p>
      {group.roomWarnings.map((warning) => (
        <p key={warning} role="alert" className="text-sm text-destructive">
          Atenção: {warning}
        </p>
      ))}

      {can(actor.role, "period.close") && (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/turmas/${group.id}/periodos`}>Fechar e reabrir períodos</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/turmas/${group.id}/horarios`}>Grade de horários</Link>
          </Button>
        </div>
      )}
      {can(actor.role, "gradebook.correct") && (
        <nav aria-label="Corrigir chamada e notas" className="flex flex-wrap gap-2">
          {group.gradeLevel.attendanceMode === "DAILY" && (
            <Button asChild variant="ghost">
              <Link href={`/aulas/${group.id}/chamada`}>Chamada</Link>
            </Button>
          )}
          {group.assignments.map((item) => (
            <span key={item.subjectId} className="flex gap-1">
              {group.gradeLevel.attendanceMode !== "DAILY" && (
                <Button asChild variant="ghost">
                  <Link href={`/aulas/${group.id}/chamada?disciplina=${item.subjectId}`}>
                    Chamada de {item.subject.name}
                  </Link>
                </Button>
              )}
              <Button asChild variant="ghost">
                <Link href={`/aulas/${group.id}/notas?disciplina=${item.subjectId}`}>
                  Notas de {item.subject.name}
                </Link>
              </Button>
            </span>
          ))}
        </nav>
      )}

      <ActionButton action={requestBatch.bind(null, group.id)} label="Gerar boletins da turma" />
      {batches.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {batches.map((batch) => (
            <li key={batch.id}>
              {stamp.format(batch.createdAt)} ·{" "}
              {batch.status === "DONE" ? (
                <a className="underline" href={`/api/documents/batch/${batch.id}`}>
                  Baixar boletins
                </a>
              ) : batch.status === "PENDING" ? (
                "Gerando..."
              ) : (
                "Falhou. Gere de novo."
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="font-semibold">Alunos</h2>
      <ItemList
        items={group.enrollments.map(({ student }) => ({
          id: student.id,
          title: student.name,
          href: `/alunos/${student.id}`,
        }))}
        empty={["Turma vazia", "Matricule alunos abaixo."]}
      />

      {previousClasses.length > 0 && (
        <nav aria-label="Filtrar pela turma anterior" className="flex flex-wrap gap-2">
          <Button asChild variant={previousClassId ? "ghost" : "secondary"}>
            <Link href={`/turmas/${group.id}`}>Todos sem turma</Link>
          </Button>
          {previousClasses.map((previous) => (
            <Button
              key={previous.id}
              asChild
              variant={previousClassId === previous.id ? "secondary" : "ghost"}
            >
              <Link href={`/turmas/${group.id}?anterior=${previous.id}`}>
                Vindos de {previous.name}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      <EnrollPanel key={previousClassId} classGroupId={group.id} candidates={students} />

      <h2 className="font-semibold">Professores</h2>
      <ItemList
        items={group.assignments.map((item) => ({
          id: item.subjectId,
          title: item.subject.name,
          detail: item.teacher.name,
          action: canConfigure && (
            <ConfirmButton
              action={unassignTeacher.bind(null, group.id, item.subjectId)}
              label="Remover"
              title="Remover atribuição?"
              description="A disciplina fica sem professor nesta turma."
            />
          ),
        }))}
        empty={["Nenhuma aula atribuída", "Atribua um professor a cada disciplina da matriz."]}
      />
      {canConfigure && (
        <>
          <RecordForm
            title="Atribuir aula"
            submitLabel="Atribuir"
            action={assignTeacher.bind(null, group.id)}
            fields={[
              {
                name: "subjectId",
                label: "Disciplina",
                type: "select",
                options: group.subjects.map((subject) => ({
                  value: subject.id,
                  label: subject.name,
                })),
              },
              {
                name: "teacherId",
                label: "Professor",
                type: "select",
                options: group.teachers.map((teacher) => ({
                  value: teacher.id,
                  label: teacher.name,
                })),
              },
            ]}
          />
          <RecordForm
            title="Dados da turma"
            submitLabel="Salvar"
            action={updateClassGroup.bind(null, group.id)}
            defaultValues={{
              name: group.name,
              shift: group.shift,
              capacity: group.capacity,
              roomId: group.roomId ?? "",
            }}
            fields={[
              { name: "name", label: "Nome da turma" },
              {
                name: "shift",
                label: "Turno",
                type: "select",
                options: Object.entries(SHIFTS).map(([value, label]) => ({ value, label })),
              },
              { name: "capacity", label: "Capacidade", type: "number" },
              {
                name: "roomId",
                label: "Sala (opcional)",
                type: "select",
                options: group.rooms.map((room) => ({
                  value: room.id,
                  label: `${room.name} (${room.capacity} lugares)`,
                })),
              },
            ]}
          />
          {!group.archivedAt && (
            <RemoveButton action={removeClassGroup.bind(null, group.id)} name={group.name} />
          )}
        </>
      )}
    </>
  );
}
