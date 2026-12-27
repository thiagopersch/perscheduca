import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Nova senha" };

export default async function Page({ searchParams }: PageProps<"/redefinir-senha">) {
  const { token } = await searchParams;

  if (typeof token !== "string") {
    return (
      <EmptyState title="Link inválido ou vencido" description="Peça um novo link por e-mail.">
        <Button asChild>
          <Link href="/recuperar-senha">Pedir novo link</Link>
        </Button>
      </EmptyState>
    );
  }
  return <ResetForm token={token} />;
}
