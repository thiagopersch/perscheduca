import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAcademicYear, updateSchool } from "@/app/actions/registrations";
import { removeSchool } from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { RemoveButton } from "@/components/removal";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { can } from "@/modules/identity/permissions";
import { getSchool } from "@/modules/school/service";

export const metadata: Metadata = { title: "Escola" };

export default async function Page({ params }: PageProps<"/gestao/escolas/[schoolId]">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { schoolId } = await params;
  const school = await getSchool(actor, schoolId);
  if (!school) notFound();

  return (
    <>
      <h1 className="text-xl font-semibold">{school.name}</h1>
      <h2 className="font-semibold">Anos letivos</h2>
      <ItemList
        items={school.years.map((year) => ({
          id: year.id,
          title: String(year.year),
          detail: year.termScheme === "BIMESTER" ? "4 bimestres" : "3 trimestres",
          href: `/gestao/anos/${year.id}`,
        }))}
        empty={["Nenhum ano letivo", "Crie o ano para montar o calendário e a matriz."]}
      />
      <RecordForm
        title="Novo ano letivo"
        submitLabel="Criar ano letivo"
        action={createAcademicYear.bind(null, school.id)}
        resetOnSuccess
        fields={[
          { name: "year", label: "Ano", type: "number" },
          {
            name: "termScheme",
            label: "Divisão do ano",
            type: "select",
            options: [
              { value: "BIMESTER", label: "4 bimestres" },
              { value: "TRIMESTER", label: "3 trimestres" },
            ],
          },
        ]}
      />
      <RecordForm
        title="Dados da escola"
        submitLabel="Salvar"
        action={updateSchool.bind(null, school.id)}
        defaultValues={{ name: school.name, inepCode: school.inepCode ?? "" }}
        fields={[
          { name: "name", label: "Nome da escola" },
          { name: "inepCode", label: "Código INEP (opcional)" },
        ]}
      />
      {can(actor.role, "school.create") && !school.archivedAt && (
        <RemoveButton action={removeSchool.bind(null, school.id)} name={school.name} />
      )}
    </>
  );
}
