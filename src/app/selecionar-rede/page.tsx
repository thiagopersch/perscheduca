import type { Metadata } from "next";
import { SignOutButton } from "@/components/sign-out-button";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { requireAccess } from "@/lib/session";
import { ROLE_LABELS } from "@/modules/identity/permissions";
import { selectMembershipAction } from "./actions";

export const metadata: Metadata = { title: "Escolher perfil" };

export default async function Page() {
  const { memberships } = await requireAccess();

  return (
    <main className="mx-auto grid w-full max-w-md gap-4 p-4">
      {memberships.length === 0 ? (
        <EmptyState
          title="Sua conta ainda não tem acesso"
          description="Peça um convite à secretaria ou à administração da sua escola."
        />
      ) : (
        <>
          <h1 className="text-xl font-semibold">Como você quer entrar?</h1>
          {memberships.map((membership) => (
            <form key={membership.id} action={selectMembershipAction}>
              <input type="hidden" name="membershipId" value={membership.id} />
              <Button type="submit" variant="outline" className="h-auto w-full flex-col py-3">
                <span>{membership.tenantName}</span>
                <span className="text-muted-foreground">{ROLE_LABELS[membership.role]}</span>
              </Button>
            </form>
          ))}
        </>
      )}
      <SignOutButton />
    </main>
  );
}
