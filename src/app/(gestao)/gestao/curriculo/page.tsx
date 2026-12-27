import type { Metadata } from "next";
import { createCourse, createGradeLevel, createSubject } from "@/app/actions/registrations";
import { setAttendanceMode } from "@/app/actions/gradebook";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { ATTENDANCE_MODES } from "@/modules/academic/schemas";
import { getCatalog } from "@/modules/academic/service";
import { can } from "@/modules/identity/permissions";

export const metadata: Metadata = { title: "Currículo" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { courses, subjects } = await getCatalog(actor);
  const canEdit = can(actor.role, "catalog.manage");

  return (
    <>
      <h1 className="text-xl font-semibold">Currículo</h1>
      <p className="text-sm text-muted-foreground">
        Vale para toda a rede e é mantido pelo admin da rede. A matriz de cada escola é montada no
        ano letivo.
      </p>
      <h2 className="font-semibold">Cursos e séries</h2>
      <ItemList
        items={courses.map((course) => ({
          id: course.id,
          title: course.name,
          detail: course.gradeLevels.map((grade) => grade.name).join(", ") || "Sem séries",
        }))}
        empty={["Nenhum curso", "Os cursos são cadastrados pelo admin da rede."]}
      />
      {canEdit && (
        <RecordForm
          title="Novo curso"
          submitLabel="Cadastrar curso"
          action={createCourse}
          resetOnSuccess
          fields={[{ name: "name", label: "Nome do curso" }]}
        />
      )}
      {canEdit && (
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
      )}
      <h2 className="font-semibold">Forma de chamada</h2>
      {courses
        .flatMap((course) => course.gradeLevels.map((grade) => ({ course, grade })))
        .map(({ course, grade }) =>
          canEdit ? (
            <RecordForm
              key={grade.id}
              title={`${course.name} · ${grade.name}`}
              submitLabel="Salvar"
              action={setAttendanceMode.bind(null, grade.id)}
              defaultValues={{ attendanceMode: grade.attendanceMode }}
              fields={[
                {
                  name: "attendanceMode",
                  label: "Chamada",
                  type: "select",
                  options: Object.entries(ATTENDANCE_MODES).map(([value, label]) => ({
                    value,
                    label,
                  })),
                },
              ]}
            />
          ) : (
            <p key={grade.id} className="text-sm">
              {course.name} · {grade.name}: {ATTENDANCE_MODES[grade.attendanceMode]}
            </p>
          ),
        )}

      <h2 className="font-semibold">Disciplinas</h2>
      <ItemList
        items={subjects.map((subject) => ({ id: subject.id, title: subject.name }))}
        empty={["Nenhuma disciplina", "As disciplinas são cadastradas pelo admin da rede."]}
      />
      {canEdit && (
        <RecordForm
          title="Nova disciplina"
          submitLabel="Cadastrar disciplina"
          action={createSubject}
          resetOnSuccess
          fields={[{ name: "name", label: "Nome da disciplina" }]}
        />
      )}
    </>
  );
}
