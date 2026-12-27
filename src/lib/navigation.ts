import type { Role } from "@/generated/prisma/enums";
import { can, ROLE_HOME } from "@/modules/identity/permissions";

export function navFor(role: Role) {
  const nav: { href: string; label: string }[] = [{ href: ROLE_HOME[role], label: "Hoje" }];
  if (can(role, "enrollment.manage")) {
    nav.push({ href: "/alunos", label: "Alunos" }, { href: "/turmas", label: "Turmas" });
  }
  if (can(role, "school.configure")) {
    nav.push(
      { href: "/gestao/escolas", label: "Escolas" },
      { href: "/gestao/curriculo", label: "Currículo" },
      { href: "/gestao/professores", label: "Professores" },
    );
  }
  if (can(role, "announcement.write")) {
    nav.push({ href: "/gestao/comunicados", label: "Comunicados" });
  }
  if (can(role, "finance.manage")) {
    nav.push({ href: "/gestao/financeiro", label: "Financeiro" });
  }
  if (can(role, "invitations.manage")) {
    nav.push(
      { href: "/gestao/convites", label: "Convites" },
      { href: "/gestao/pessoas", label: "Pessoas" },
    );
  }
  if (can(role, "settings.manage")) {
    nav.push({ href: "/gestao/configuracoes", label: "Configurações" });
  }
  return nav;
}
