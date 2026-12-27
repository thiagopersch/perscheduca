import type { Metadata } from "next";
import { createCourse, createGradeLevel, createSubject } from "@/app/actions/registrations";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { getCatalog } from "@/modules/academic/service";

export const metadata: Metadata = { title: "Currículo" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { courses, subjects } = await getCatalog(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Currículo</h1>
      <p className="text-sm text-muted-foreground">
        Vale para toda a rede. A matriz de cada escola é montada no ano letivo.
      </p>
      <h2 className="font-semibold">Cursos e séries</h2>
      <ItemList
        items={courses.map((course) => ({
          id: course.id,
          title: course.name,
          detail: course.gradeLevels.map((grade) => grade.name).join(", ") || "Sem séries",
        }))}
        empty={["Nenhum curso", "Comece cadastrando um curso."]}
      />
      <RecordForm
        title="Novo curso"
        submitLabel="Cadastrar curso"
        action={createCourse}
        resetOnSuccess
        fields={[{ name: "name", label: "Nome do curso" }]}
      />
      <RecordForm
        title="Nova série"
        submitLabel="Cadastrar série"
        action={createGradeLevel}
        resetOnSuccess
        fields={[
          {
            name: "courseId",
            label: "Curso",
            type: "select",
            options: courses.map((course) => ({ value: course.id, label: course.name })),
          },
          { name: "name", label: "Nome da série" },
          { name: "position", label: "Ordem no curso", type: "number" },
        ]}
      />
      <h2 className="font-semibold">Disciplinas</h2>
      <ItemList
        items={subjects.map((subject) => ({ id: subject.id, title: subject.name }))}
        empty={["Nenhuma disciplina", "Cadastre as disciplinas da rede."]}
      />
      <RecordForm
        title="Nova disciplina"
        submitLabel="Cadastrar disciplina"
        action={createSubject}
        resetOnSuccess
        fields={[{ name: "name", label: "Nome da disciplina" }]}
      />
    </>
  );
}
