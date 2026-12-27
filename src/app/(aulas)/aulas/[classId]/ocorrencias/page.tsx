import type { Metadata } from "next";
import { ItemList } from "@/components/item-list";
import { Occurrences } from "@/components/occurrences";
import { requireActor } from "@/lib/session";
import { listClassStudents, listOccurrences } from "@/modules/pedagogy/service";

export const metadata: Metadata = { title: "Ocorrências" };

export default async function Page({
  params,
  searchParams,
}: PageProps<"/aulas/[classId]/ocorrencias">) {
  const actor = await requireActor(["TEACHER", "SCHOOL_MANAGEMENT"]);
  const { classId } = await params;
  const { group, students } = await listClassStudents(actor, classId);
  const studentId = String((await searchParams).aluno ?? "");
  const selected = students.find((item) => item.id === studentId);
  const record = selected && (await listOccurrences(actor, selected.id));

  return (
    <>
      <h1 className="text-xl font-semibold">Ocorrências · {group.name}</h1>
      {selected && record ? (
        <>
          <h2 className="font-semibold">{selected.name}</h2>
          <Occurrences studentId={selected.id} items={record.items} />
        </>
      ) : (
        <ItemList
          items={students.map((student) => ({
            id: student.id,
            title: student.name,
            href: `/aulas/${classId}/ocorrencias?aluno=${student.id}`,
          }))}
          empty={["Nenhum aluno", "A turma ainda não tem matrículas."]}
        />
      )}
    </>
  );
}
