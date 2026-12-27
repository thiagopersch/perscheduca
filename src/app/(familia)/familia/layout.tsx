import { AppShell } from "@/components/app-shell";
import { requireActor } from "@/lib/session";

export default async function Layout({ children }: LayoutProps<"/familia">) {
  await requireActor(["FAMILY"]);
  return <AppShell nav={[{ href: "/familia", label: "Hoje" }]}>{children}</AppShell>;
}
