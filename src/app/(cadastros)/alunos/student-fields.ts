import type { FieldConfig } from "@/components/record-form";
import type { Actor } from "@/lib/authorization";
import { listSchools } from "@/modules/school/service";

export async function studentFields(actor: Actor): Promise<FieldConfig[]> {
  const schools = await listSchools(actor);
  return [
    {
      name: "schoolId",
      label: "Escola",
      type: "select",
      options: schools.map((school) => ({ value: school.id, label: school.name })),
    },
    { name: "name", label: "Nome completo" },
    { name: "birthDate", label: "Data de nascimento", type: "date" },
    { name: "cpf", label: "CPF (opcional)" },
    { name: "code", label: "Código interno (opcional)" },
    { name: "nis", label: "NIS (opcional, Bolsa Família)" },
    { name: "email", label: "E-mail do aluno (opcional, para acesso ao portal)", type: "email" },
  ];
}
