import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { updateTeacher } from "@/app/actions/registrations";
import { removeTeacher } from "@/app/actions/records";
import { RecordForm } from "@/components/record-form";
import { RemoveButton } from "@/components/removal";
import { requireActor } from "@/lib/session";
import { getTeacher } from "@/modules/academic/service";
import { teacherFields } from "../teacher-fields";

export const metadata: Metadata = { title: "Professor" };

export default async function Page({ params }: PageProps<"/gestao/professores/[teacherId]">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { teacherId } = await params;
  const teacher = await getTeacher(actor, teacherId);
  if (!teacher) notFound();

  return (
    <>
      <h1 className="text-xl font-semibold">{teacher.name}</h1>
      <RecordForm
        title="Dados do professor"
        submitLabel="Salvar"
        action={updateTeacher.bind(null, teacher.id)}
        fields={await teacherFields(actor)}
        defaultValues={{
          name: teacher.name,
          email: teacher.email ?? "",
          /* Só as escolas que aparecem na tela; as demais são preservadas. */
          schoolIds: teacher.schools
            .map((link) => link.schoolId)
            .filter((id) => actor.schoolIds === "all" || actor.schoolIds.includes(id)),
          subjectIds: teacher.subjects.map((link) => link.subjectId),
        }}
      />
      {teacher.archivedAt ? (
        <p className="text-sm text-muted-foreground">Professor inativo.</p>
      ) : (
        <RemoveButton action={removeTeacher.bind(null, teacher.id)} name={teacher.name} />
      )}
    </>
  );
}
