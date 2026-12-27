import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { ROLE_LABELS } from "@/modules/identity/permissions";
import { findInvitation } from "@/modules/identity/service";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Convite" };

export default async function Page({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const invitation = await findInvitation(token);

  if (!invitation) {
    return (
      <EmptyState
        title="Convite não é mais válido"
        description="Ele pode ter vencido, sido cancelado ou já usado. Peça um novo à sua escola."
      >
        <Button asChild>
          <Link href="/login">Ir para o login</Link>
        </Button>
      </EmptyState>
    );
  }

  const session = await getSession();
  const { tenantName, role, email, existingUserId } = invitation;
  const description = `Perfil "${ROLE_LABELS[role]}" para ${email}.`;

  if (existingUserId && session?.user.id !== existingUserId) {
    return (
      <EmptyState
        title={`Convite para ${tenantName}`}
        description={`${description} Você já tem conta: entre com ela para aceitar.`}
      >
        {session ? (
          <SignOutButton />
        ) : (
          <Button asChild>
            <Link href={`/login?convite=${token}`}>Entrar para aceitar</Link>
          </Button>
        )}
      </EmptyState>
    );
  }

  return (
    <AcceptForm
      token={token}
      title={`Convite para ${tenantName}`}
      description={description}
      needsAccount={!existingUserId}
    />
  );
}
