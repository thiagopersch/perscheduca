import type { Metadata } from "next";
import { createRoom, removeRoom, restoreRoom, updateRoom } from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { InactiveList, RemoveButton } from "@/components/removal";
import { requireActor } from "@/lib/session";
import { listRooms } from "@/modules/academic/records";
import { findRoomProblems } from "@/modules/academic/rooms";
import { listSchools } from "@/modules/school/service";

export const metadata: Metadata = { title: "Salas" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const rooms = await listRooms(actor);
  const schools = await listSchools(actor);
  const fields = [
    { name: "name", label: "Nome da sala" },
    { name: "capacity", label: "Lugares", type: "number" as const },
  ];

  return (
    <>
      <h1 className="text-xl font-semibold">Salas</h1>
      <p className="text-sm text-muted-foreground">
        A sala de cada turma é escolhida na própria turma.
      </p>
      <ItemList
        items={rooms
          .filter((room) => !room.archivedAt)
          .map((room) => {
            const problems = findRoomProblems(
              room.capacity,
              room.classGroups.map((group) => ({
                className: group.name,
                year: group.academicYear.year,
                shift: group.shift,
                classCapacity: group.capacity,
              })),
            );
            return {
              id: room.id,
              title: `${room.name} · ${room.school.name}`,
              detail: `${room.capacity} lugares · ${
                room.classGroups.map((group) => group.name).join(", ") || "sem turma"
              }`,
              action: <RemoveButton action={removeRoom.bind(null, room.id)} name={room.name} />,
              extra: (
                <>
                  {problems.map((problem) => (
                    <p key={problem} className="text-sm text-destructive">
                      Atenção: {problem}
                    </p>
                  ))}
                  <details>
                    <summary className="min-h-11 cursor-pointer py-2 text-sm underline">
                      Editar
                    </summary>
                    <RecordForm
                      title={`Editar ${room.name}`}
                      submitLabel="Salvar"
                      action={updateRoom.bind(null, room.id)}
                      defaultValues={{ name: room.name, capacity: room.capacity }}
                      fields={fields}
                    />
                  </details>
                </>
              ),
            };
          })}
        empty={["Nenhuma sala", "Cadastre a primeira no formulário abaixo."]}
      />
      <RecordForm
        title="Nova sala"
        submitLabel="Cadastrar sala"
        action={createRoom}
        resetOnSuccess
        fields={[
          {
            name: "schoolId",
            label: "Escola",
            type: "select",
            options: schools.map((school) => ({ value: school.id, label: school.name })),
          },
          ...fields,
        ]}
      />
      <InactiveList
        items={rooms
          .filter((room) => room.archivedAt)
          .map((room) => ({
            id: room.id,
            title: `${room.name} · ${room.school.name}`,
            restore: restoreRoom.bind(null, room.id),
          }))}
      />
    </>
  );
}
