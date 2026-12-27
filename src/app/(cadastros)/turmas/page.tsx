import type { Metadata } from "next";
import Link from "next/link";
import { createClassGroup } from "@/app/actions/registrations";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { SHIFTS } from "@/modules/academic/schemas";
import { getCatalog, listClassGroups } from "@/modules/academic/service";
import { can } from "@/modules/identity/permissions";
import { listAcademicYears } from "@/modules/school/service";

export const metadata: Metadata = { title: "Turmas" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const groups = await listClassGroups(actor);
  const canCreate = can(actor.role, "school.configure");
  const years = canCreate ? await listAcademicYears(actor) : [];
  const courses = canCreate ? (await getCatalog(actor)).courses : [];

  return (
    <>
      <h1 className="text-xl font-semibold">Turmas</h1>
      <p className="flex flex-wrap gap-x-4">
        <Link className="inline-flex min-h-11 items-center underline" href="/turmas/rematriculas">
          Pedidos de rematrícula
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/turmas/vagas">
          Vagas e transferências
        </Link>
        <Link className="inline-flex min-h-11 items-center underline" href="/turmas/bolsa-familia">
          Frequência Bolsa Família
        </Link>
      </p>
      <ItemList
        items={groups.map((group) => ({
          id: group.id,
          title: `${group.name} · ${group.academicYear.year}`,
          detail: [
            group.academicYear.school.name,
            group.gradeLevel.name,
            SHIFTS[group.shift],
            `${group._count.enrollments} de ${group.capacity} vagas ocupadas`,
          ].join(" · "),
          href: `/turmas/${group.id}`,
        }))}
        empty={["Nenhuma turma", "As turmas são criadas pela direção em um ano letivo."]}
      />
      {canCreate && (
        <RecordForm
          title="Nova turma"
          submitLabel="Criar turma"
          action={createClassGroup}
          resetOnSuccess
          fields={[
            {
              name: "academicYearId",
              label: "Escola e ano letivo",
              type: "select",
              options: years.map((year) => ({
                value: year.id,
                label: `${year.school.name} · ${year.year}`,
              })),
            },
            {
              name: "gradeLevelId",
              label: "Série",
              type: "select",
              options: courses.flatMap((course) =>
                course.gradeLevels.map((grade) => ({
                  value: grade.id,
                  label: `${course.name} · ${grade.name}`,
                })),
              ),
            },
            { name: "name", label: "Nome da turma" },
            {
              name: "shift",
              label: "Turno",
              type: "select",
              options: Object.entries(SHIFTS).map(([value, label]) => ({ value, label })),
            },
            { name: "capacity", label: "Capacidade", type: "number" },
          ]}
        />
      )}
    </>
  );
}
