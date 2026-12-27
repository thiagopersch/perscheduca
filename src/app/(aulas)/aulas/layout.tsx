import { AppShell } from "@/components/app-shell";
import { OfflineSync } from "@/components/offline-sync";
import { navFor } from "@/lib/navigation";
import { requireActor } from "@/lib/session";

/* Chamada e notas: o professor lança e a direção corrige. */
export default async function Layout({ children }: LayoutProps<"/aulas">) {
  const actor = await requireActor(["TEACHER", "SCHOOL_MANAGEMENT"]);
  return (
    <AppShell nav={navFor(actor.role)}>
      <OfflineSync userId={actor.userId}>{children}</OfflineSync>
    </AppShell>
  );
}
