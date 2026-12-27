import { AppShell } from "@/components/app-shell";
import { navFor } from "@/lib/navigation";
import { requireActor } from "@/lib/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  return <AppShell nav={navFor(actor.role)}>{children}</AppShell>;
}
