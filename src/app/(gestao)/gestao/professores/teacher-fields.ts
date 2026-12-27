import type { FieldConfig } from "@/components/record-form";
import type { Actor } from "@/lib/authorization";
import { getCatalog } from "@/modules/academic/service";
import { listSchools } from "@/modules/school/service";

export async function teacherFields(actor: Actor): Promise<FieldConfig[]> {
  const schools = await listSchools(actor);
  const { subjects } = await getCatalog(actor);
  return [
    { name: "name", label: "Nome completo" },
    { name: "email", label: "E-mail (opcional)", type: "email" },
    {
      name: "schoolIds",
      label: "Escolas",
      type: "checkboxes",
      options: schools.map((school) => ({ value: school.id, label: school.name })),
    },
    {
      name: "subjectIds",
      label: "Disciplinas que leciona",
      type: "checkboxes",
      options: subjects.map((subject) => ({ value: subject.id, label: subject.name })),
    },
  ];
}
