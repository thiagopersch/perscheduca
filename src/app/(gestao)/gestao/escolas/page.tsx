import type { Metadata } from "next";
import { createSchool } from "@/app/actions/registrations";
import { restoreSchool } from "@/app/actions/records";
import { ItemList } from "@/components/item-list";
import { InactiveList } from "@/components/removal";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { can } from "@/modules/identity/permissions";
import { listArchivedSchools, listSchools } from "@/modules/school/service";

export const metadata: Metadata = { title: "Escolas" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const schools = await listSchools(actor);
  const inactive = can(actor.role, "school.create") ? await listArchivedSchools(actor) : [];

  return (
    <>
      <h1 className="text-xl font-semibold">Escolas</h1>
      <ItemList
        items={schools.map((school) => ({
          id: school.id,
          title: school.name,
          detail: school.inepCode && `INEP ${school.inepCode}`,
          href: `/gestao/escolas/${school.id}`,
        }))}
        empty={["Nenhuma escola", "Nenhuma escola está disponível para o seu perfil."]}
      />
      {can(actor.role, "school.create") && (
        <RecordForm
          title="Nova escola"
          submitLabel="Cadastrar escola"
          action={createSchool}
          resetOnSuccess
          fields={[
            { name: "name", label: "Nome da escola" },
            { name: "inepCode", label: "Código INEP (opcional)" },
          ]}
        />
      )}
      <InactiveList
        items={inactive.map((school) => ({
          id: school.id,
          title: school.name,
          restore: restoreSchool.bind(null, school.id),
        }))}
      />
    </>
  );
}
