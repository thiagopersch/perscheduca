import { AppShell } from "@/components/app-shell";
import { requireActor } from "@/lib/session";

export default async function Layout({ children }: LayoutProps<"/secretaria">) {
  await requireActor(["SECRETARY"]);
  return <AppShell nav={[{ href: "/secretaria", label: "Hoje" }]}>{children}</AppShell>;
}
