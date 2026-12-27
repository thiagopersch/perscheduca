import type { Metadata } from "next";
import Link from "next/link";
import { createClassGroup } from "@/app/actions/registrations";
import { restoreClassGroup } from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { InactiveList } from "@/components/removal";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { SHIFTS } from "@/modules/academic/schemas";
import { getCatalog, listArchivedClassGroups, listClassGroups } from "@/modules/academic/service";
import { can } from "@/modules/identity/permissions";
import { listRooms } from "@/modules/academic/records";
import { listAcademicYears } from "@/modules/school/service";

export const metadata: Metadata = { title: "Turmas" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const groups = await listClassGroups(actor);
  const canCreate = can(actor.role, "school.configure");
  const years = canCreate ? await listAcademicYears(actor) : [];
  const courses = canCreate ? (await getCatalog(actor)).courses : [];
  const rooms = canCreate ? (await listRooms(actor)).filter((room) => !room.archivedAt) : [];
  const inactive = canCreate ? await listArchivedClassGroups(actor) : [];

  return (
    <>
      <h1 className="text-xl font-semibold">Turmas</h1>
      <p className="flex flex-wrap gap-x-4">
        <Link className="inline-flex min-h-11 items-center underline" href="/turmas/rematriculas">
          Pedidos de rematrícula
        </Link>
        {canCreate && (
          <Link className="inline-flex min-h-11 items-center underline" href="/turmas/salas">
            Salas
          </Link>
        )}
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
            {
              name: "roomId",
              label: "Sala (opcional, da mesma escola)",
              type: "select",
              options: rooms.map((room) => ({
                value: room.id,
                label: `${room.school.name} · ${room.name} (${room.capacity} lugares)`,
              })),
            },
          ]}
        />
      )}
      <InactiveList
        items={inactive.map((group) => ({
          id: group.id,
          title: `${group.name} · ${group.academicYear.year} · ${group.academicYear.school.name}`,
          restore: restoreClassGroup.bind(null, group.id),
        }))}
      />
    </>
  );
}
