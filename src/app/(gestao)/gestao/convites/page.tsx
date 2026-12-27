import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requireActor } from "@/lib/session";
import { can, ROLE_HOME, ROLE_LABELS } from "@/modules/identity/permissions";
import { listOpenInvitations } from "@/modules/identity/service";
import { listSchools } from "@/modules/school/service";
import { InviteForm } from "./invite-form";
import { RevokeButton } from "./revoke-button";

export const metadata: Metadata = { title: "Convites" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function Page() {
  const actor = await requireActor();
  if (!can(actor.role, "invitations.manage")) redirect(ROLE_HOME[actor.role]);
  const invitations = await listOpenInvitations(actor);
  const schools = await listSchools(actor);

  return (
    <>
      <h1 className="text-xl font-semibold">Convites</h1>
      <InviteForm schools={schools.map(({ id, name }) => ({ id, name }))} />
      <h2 className="font-semibold">Aguardando resposta</h2>
      {invitations.length === 0 ? (
        <EmptyState
          title="Nenhum convite pendente"
          description="Use o formulário acima para convidar uma pessoa."
        />
      ) : (
        <ul className="grid gap-2">
          {invitations.map((invitation) => (
            <li key={invitation.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium break-all">{invitation.email}</p>
                    <p className="text-sm text-muted-foreground">
                      {[ROLE_LABELS[invitation.role], ...invitation.schoolNames].join(" · ")} ·{" "}
                      {invitation.expired ? (
                        <Badge variant="destructive">Vencido</Badge>
                      ) : (
                        `vale até ${date.format(invitation.expiresAt)}`
                      )}
                    </p>
                  </div>
                  <RevokeButton id={invitation.id} email={invitation.email} />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
