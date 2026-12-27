import type { Metadata } from "next";
import Link from "next/link";
import { createTeacher } from "@/app/actions/registrations";
import { restoreTeacher } from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { InactiveList } from "@/components/removal";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { listTeachers } from "@/modules/academic/service";
import { teacherFields } from "./teacher-fields";

export const metadata: Metadata = { title: "Professores" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const teachers = await listTeachers(actor);
  const inactive = await listTeachers(actor, { archived: true });

  return (
    <>
      <h1 className="text-xl font-semibold">Professores</h1>
      <Link
        className="inline-flex min-h-11 items-center underline"
        href="/gestao/professores/importar"
      >
        Importar planilha
      </Link>
      <ItemList
        items={teachers.map((teacher) => ({
          id: teacher.id,
          title: teacher.name,
          detail: teacher.subjects.map((link) => link.subject.name).join(", ") || "Sem disciplinas",
          href: `/gestao/professores/${teacher.id}`,
        }))}
        empty={["Nenhum professor", "Cadastre o primeiro no formulário abaixo."]}
      />
      <RecordForm
        title="Novo professor"
        submitLabel="Cadastrar professor"
        action={createTeacher}
        resetOnSuccess
        fields={await teacherFields(actor)}
        defaultValues={{ schoolIds: [], subjectIds: [] }}
      />
      <InactiveList
        items={inactive.map((teacher) => ({
          id: teacher.id,
          title: teacher.name,
          restore: restoreTeacher.bind(null, teacher.id),
        }))}
      />
    </>
  );
}
