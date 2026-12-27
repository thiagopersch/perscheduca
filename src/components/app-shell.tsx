import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAccess } from "@/lib/session";
import { can, ROLE_LABELS } from "@/modules/identity/permissions";

export type NavItem = { href: string; label: string };

export async function AppShell({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  const { actor, memberships, user } = await requireAccess();

  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:bg-background focus:p-3"
      >
        Pular para o conteúdo
      </a>
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{actor?.tenantName}</p>
            <p className="text-sm text-muted-foreground">
              {user.name} · {actor && ROLE_LABELS[actor.role]}
            </p>
          </div>
          <div className="flex gap-2">
            {memberships.length > 1 && (
              <Button asChild variant="ghost">
                <Link href="/selecionar-rede">Trocar perfil</Link>
              </Button>
            )}
            <SignOutButton />
          </div>
        </div>
        {actor && can(actor.role, "enrollment.manage") && (
          <form
            action="/alunos"
            role="search"
            className="mx-auto flex w-full max-w-4xl gap-2 px-4 pb-2"
          >
            <Input name="q" aria-label="Buscar aluno" placeholder="Nome, CPF ou código do aluno" />
            <Button type="submit" variant="secondary">
              Buscar
            </Button>
          </form>
        )}
        <nav
          aria-label="Principal"
          className="mx-auto flex w-full max-w-4xl flex-wrap gap-1 px-4 pb-2"
        >
          {nav.map((item) => (
            <Button key={item.href} asChild variant="ghost">
              <Link href={item.href}>{item.label}</Link>
            </Button>
          ))}
        </nav>
      </header>
      <main id="conteudo" className="mx-auto grid w-full max-w-4xl content-start gap-4 p-4">
        {children}
      </main>
    </>
  );
}
