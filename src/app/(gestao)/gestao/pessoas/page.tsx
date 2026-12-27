import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { removeMembership, removeMembershipSchool } from "@/app/actions/people";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import { requireActor } from "@/lib/session";
import { can, ROLE_HOME, ROLE_LABELS } from "@/modules/identity/permissions";
import { listPeople } from "@/modules/identity/service";

export const metadata: Metadata = { title: "Pessoas" };

export default async function Page() {
  const actor = await requireActor();
  if (!can(actor.role, "invitations.manage")) redirect(ROLE_HOME[actor.role]);
  const people = await listPeople(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Pessoas com acesso</h1>
      <ItemList
        items={people.map((person) => ({
          id: person.membershipId,
          title: person.name,
          detail: `${ROLE_LABELS[person.role]} · ${person.email}`,
          action: !person.own && (
            <ConfirmButton
              action={removeMembership.bind(null, person.membershipId)}
              label="Retirar acesso"
              title="Retirar o acesso?"
              description={`${person.name} deixa de entrar na rede com este perfil.`}
            />
          ),
          extra: person.schools.length > 0 && (
            <ul className="grid gap-2">
              {person.schools.map((school) => (
                <li key={school.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">{school.name}</span>
                  <ConfirmButton
                    action={removeMembershipSchool.bind(null, person.membershipId, school.id)}
                    label="Retirar escola"
                    title="Retirar a escola?"
                    description={`${person.name} deixa de acessar ${school.name}.`}
                  />
                </li>
              ))}
            </ul>
          ),
        }))}
        empty={["Ninguém ainda", "Convide as pessoas na tela de convites."]}
      />
    </>
  );
}
