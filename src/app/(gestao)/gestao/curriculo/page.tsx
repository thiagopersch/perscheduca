import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createCourse, createGradeLevel, createSubject } from "@/app/actions/registrations";
import { setAttendanceMode } from "@/app/actions/gradebook";
import {
  removeCourse,
  removeGradeLevel,
  removeSubject,
  restoreCatalogItem,
  updateCourse,
  updateGradeLevel,
  updateSubject,
} from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { InactiveList, RemoveButton } from "@/components/removal";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { ATTENDANCE_MODES } from "@/modules/academic/schemas";
import { getArchivedCatalog, getCatalog } from "@/modules/academic/service";
import { can } from "@/modules/identity/permissions";

export const metadata: Metadata = { title: "Currículo" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { courses, subjects } = await getCatalog(actor);
  const canEdit = can(actor.role, "catalog.manage");
  const inactive = canEdit ? await getArchivedCatalog(actor) : null;
  const grades = courses.flatMap((course) =>
    course.gradeLevels.map((grade) => ({ course, grade })),
  );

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
          action: canEdit && (
            <RemoveButton action={removeCourse.bind(null, course.id)} name={course.name} />
          ),
          extra: canEdit && (
            <Edit>
              <RecordForm
                title={`Editar ${course.name}`}
                submitLabel="Salvar"
                action={updateCourse.bind(null, course.id)}
                defaultValues={{ name: course.name }}
                fields={[{ name: "name", label: "Nome do curso" }]}
              />
            </Edit>
          ),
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
      {canEdit && grades.length > 0 && (
        <>
          <h2 className="font-semibold">Séries</h2>
          <ItemList
            items={grades.map(({ course, grade }) => ({
              id: grade.id,
              title: `${course.name} · ${grade.name}`,
              action: (
                <RemoveButton action={removeGradeLevel.bind(null, grade.id)} name={grade.name} />
              ),
              extra: (
                <Edit>
                  <RecordForm
                    title={`Editar ${grade.name}`}
                    submitLabel="Salvar"
                    action={updateGradeLevel.bind(null, grade.id)}
                    defaultValues={{ name: grade.name, position: grade.position }}
                    fields={[
                      { name: "name", label: "Nome da série" },
                      { name: "position", label: "Ordem no curso", type: "number" },
                    ]}
                  />
                </Edit>
              ),
            }))}
            empty={["Nenhuma série", ""]}
          />
        </>
      )}
      <h2 className="font-semibold">Forma de chamada</h2>
      {grades.map(({ course, grade }) =>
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
        items={subjects.map((subject) => ({
          id: subject.id,
          title: subject.name,
          action: canEdit && (
            <RemoveButton action={removeSubject.bind(null, subject.id)} name={subject.name} />
          ),
          extra: canEdit && (
            <Edit>
              <RecordForm
                title={`Editar ${subject.name}`}
                submitLabel="Salvar"
                action={updateSubject.bind(null, subject.id)}
                defaultValues={{ name: subject.name }}
                fields={[{ name: "name", label: "Nome da disciplina" }]}
              />
            </Edit>
          ),
        }))}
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
      {inactive && (
        <InactiveList
          items={[
            ...inactive.courses.map((item) => ({
              id: item.id,
              title: `Curso: ${item.name}`,
              restore: restoreCatalogItem.bind(null, "course", item.id),
            })),
            ...inactive.gradeLevels.map((item) => ({
              id: item.id,
              title: `Série: ${item.course.name} · ${item.name}`,
              restore: restoreCatalogItem.bind(null, "gradeLevel", item.id),
            })),
            ...inactive.subjects.map((item) => ({
              id: item.id,
              title: `Disciplina: ${item.name}`,
              restore: restoreCatalogItem.bind(null, "subject", item.id),
            })),
          ]}
        />
      )}
    </>
  );
}

function Edit({ children }: { children: ReactNode }) {
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-sm underline">Editar</summary>
      {children}
    </details>
  );
}
