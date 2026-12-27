import type { Metadata } from "next";
import { createAnnouncement } from "@/app/actions/family";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { listAnnouncements } from "@/modules/family/service";

export const metadata: Metadata = { title: "Comunicados" };

const stamp = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
});

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const { schools, classes, announcements } = await listAnnouncements(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Comunicados</h1>
      <RecordForm
        title="Novo comunicado"
        submitLabel="Publicar"
        action={createAnnouncement}
        resetOnSuccess
        confirmation={{
          title: "Publicar comunicado?",
          description: "As famílias do público escolhido serão avisadas. Não há como desfazer.",
        }}
        fields={[
          {
            name: "target",
            label: "Para quem",
            type: "select",
            options: [
              ...schools.map((school) => ({
                value: `school:${school.id}`,
                label: `Toda a ${school.name}`,
              })),
              ...classes.map((group) => ({
                value: `class:${group.id}`,
                label: `${group.name} · ${group.academicYear.school.name}`,
              })),
            ],
          },
          { name: "title", label: "Título" },
          { name: "body", label: "Mensagem", type: "textarea" },
        ]}
      />
      <ItemList
        items={announcements.map((item) => ({
          id: item.id,
          title: item.title,
          detail: `${stamp.format(item.createdAt)} · ${item.classGroup?.name ?? item.school.name} · ${item._count.reads} leitura(s) confirmada(s)`,
        }))}
        empty={["Nenhum comunicado", "Os comunicados publicados aparecem aqui."]}
      />
    </>
  );
}
