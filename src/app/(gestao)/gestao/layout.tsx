import { AppShell, type NavItem } from "@/components/app-shell";
import { requireActor } from "@/lib/session";
import { can } from "@/modules/identity/permissions";

export default async function Layout({ children }: LayoutProps<"/gestao">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const nav: NavItem[] = [{ href: "/gestao", label: "Hoje" }];
  if (can(actor.role, "invitations.manage")) {
    nav.push({ href: "/gestao/convites", label: "Convites" });
  }
  return <AppShell nav={nav}>{children}</AppShell>;
}
