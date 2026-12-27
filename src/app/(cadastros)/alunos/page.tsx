import type { Metadata } from "next";
import Link from "next/link";
import { ItemList } from "@/components/item-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireActor } from "@/lib/session";
import { listStudents, PAGE_SIZE } from "@/modules/enrollment/service";

export const metadata: Metadata = { title: "Alunos" };

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export default async function Page({ searchParams }: PageProps<"/alunos">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const { students, total, page } = await listStudents(actor, {
    query,
    page: Number(params.pagina),
  });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (target: number) =>
    `/alunos?${new URLSearchParams({ q: query, pagina: String(target) })}`;

  return (
    <>
      <h1 className="text-xl font-semibold">Alunos</h1>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/alunos/novo">Novo aluno</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/alunos/importar">Importar planilha</Link>
        </Button>
      </div>
      <form className="flex gap-2" role="search">
        <Input name="q" defaultValue={query} aria-label="Buscar por nome" placeholder="Nome" />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        {total} {total === 1 ? "aluno" : "alunos"} · página {page} de {pages}
      </p>
      <ItemList
        items={students.map((student) => ({
          id: student.id,
          title: student.name,
          detail: `${date.format(student.birthDate)} · ${student.school.name}`,
          href: `/alunos/${student.id}`,
        }))}
        empty={
          query
            ? ["Nenhum resultado", "Confira o nome digitado."]
            : ["Nenhum aluno", "Cadastre um aluno ou importe uma planilha."]
        }
      />
      <nav aria-label="Páginas" className="flex justify-between">
        {page > 1 ? (
          <Button asChild variant="ghost">
            <Link href={href(page - 1)}>Anterior</Link>
          </Button>
        ) : (
          <span />
        )}
        {page < pages && (
          <Button asChild variant="ghost">
            <Link href={href(page + 1)}>Próxima</Link>
          </Button>
        )}
      </nav>
    </>
  );
}
