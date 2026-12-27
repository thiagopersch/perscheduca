import { AppShell } from "@/components/app-shell";
import { requireActor } from "@/lib/session";

export default async function Layout({ children }: LayoutProps<"/professor">) {
  await requireActor(["TEACHER"]);
  return <AppShell nav={[{ href: "/professor", label: "Hoje" }]}>{children}</AppShell>;
}
