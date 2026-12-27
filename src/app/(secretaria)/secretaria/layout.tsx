import { AppShell } from "@/components/app-shell";
import { navFor } from "@/lib/navigation";
import { requireActor } from "@/lib/session";

export default async function Layout({ children }: LayoutProps<"/secretaria">) {
  const actor = await requireActor(["SECRETARY"]);
  return <AppShell nav={navFor(actor.role)}>{children}</AppShell>;
}
