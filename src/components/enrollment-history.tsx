import { changeClass, closeEnrollment } from "@/app/actions/registrations";
import { RecordForm } from "@/components/record-form";
import { EmptyState } from "@/components/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ENROLLMENT_EVENTS } from "@/modules/enrollment/schemas";
import type { getStudentRecord } from "@/modules/enrollment/service";

type Enrollments = Awaited<ReturnType<typeof getStudentRecord>>["enrollments"];
type Group = { id: string; name: string; academicYearId: string };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const STATUS = { ACTIVE: "Ativa", TRANSFERRED: "Transferida", CANCELLED: "Cancelada" } as const;

export function EnrollmentHistory({
  enrollments,
  groups,
}: {
  enrollments: Enrollments;
  groups: Group[];
}) {
  if (enrollments.length === 0) {
    return (
      <EmptyState title="Sem matrícula" description="A matrícula é feita na página da turma." />
    );
  }
  return (
    <>
      {enrollments.map((enrollment) => {
        const { classGroup } = enrollment;
        const targets = groups.filter(
          (group) =>
            group.academicYearId === classGroup.academicYearId && group.id !== classGroup.id,
        );
        /* Só mexe na matrícula quem administra a escola dela. */
        const manageable = groups.some((group) => group.id === classGroup.id);
        return (
          <div key={enrollment.id} className="grid gap-4">
            <Card>
              <CardHeader>
                <CardTitle>
                  {enrollment.year} · {classGroup.name} · {STATUS[enrollment.status]}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1 text-sm">
                <p className="text-muted-foreground">{classGroup.academicYear.school.name}</p>
                <ol className="grid gap-1">
                  {enrollment.history.map((item) => (
                    <li key={item.id}>
                      {date.format(item.effectiveOn)} · {ENROLLMENT_EVENTS[item.event]} ·{" "}
                      {item.className}
                      {item.reason && ` · ${item.reason}`}
                    </li>
                  ))}
                </ol>
                <p className="flex flex-wrap gap-4 pt-2">
                  <a className="underline" href={`/api/documents/report-card/${enrollment.id}`}>
                    Boletim (PDF)
                  </a>
                  {enrollment.status === "ACTIVE" && (
                    <a className="underline" href={`/api/documents/declaration/${enrollment.id}`}>
                      Declaração de matrícula (PDF)
                    </a>
                  )}
                </p>
              </CardContent>
            </Card>
            {enrollment.status === "ACTIVE" && manageable && (
              <>
                {targets.length > 0 && (
                  <RecordForm
                    title="Trocar de turma"
                    submitLabel="Trocar de turma"
                    action={changeClass.bind(null, enrollment.id)}
                    fields={[
                      {
                        name: "classGroupId",
                        label: "Nova turma",
                        type: "select",
                        options: targets.map((group) => ({ value: group.id, label: group.name })),
                      },
                      { name: "effectiveOn", label: "Data", type: "date" },
                      { name: "reason", label: "Motivo" },
                    ]}
                  />
                )}
                <RecordForm
                  title="Encerrar matrícula"
                  submitLabel="Encerrar matrícula"
                  action={closeEnrollment.bind(null, enrollment.id)}
                  confirmation={{
                    title: "Encerrar esta matrícula?",
                    description: "A vaga é liberada. O histórico continua registrado.",
                  }}
                  fields={[
                    {
                      name: "kind",
                      label: "Tipo",
                      type: "select",
                      options: [
                        { value: "TRANSFERRED", label: "Transferência para outra escola" },
                        { value: "CANCELLED", label: "Cancelamento" },
                      ],
                    },
                    { name: "effectiveOn", label: "Data", type: "date" },
                    { name: "reason", label: "Motivo" },
                  ]}
                />
              </>
            )}
          </div>
        );
      })}
    </>
  );
}
