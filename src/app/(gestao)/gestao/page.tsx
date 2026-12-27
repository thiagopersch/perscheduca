import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/session";
import { can } from "@/modules/identity/permissions";

export const metadata: Metadata = { title: "Hoje" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const canInvite = can(actor.role, "invitations.manage");

  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      <EmptyState
        title="Nenhuma tarefa para hoje"
        description={
          canInvite
            ? "Enquanto os cadastros não chegam, convide a sua equipe."
            : "As pendências da escola vão aparecer aqui."
        }
      >
        {canInvite && (
          <Button asChild>
            <Link href="/gestao/convites">Convidar pessoas</Link>
          </Button>
        )}
      </EmptyState>
    </>
  );
}
