import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page({ searchParams }: PageProps<"/login">) {
  if (await getSession()) redirect("/inicio");
  const { convite, senha } = await searchParams;
  /* Só aceita o formato de um token, para não virar redirecionamento aberto. */
  const invitation = typeof convite === "string" && /^[\w-]{43}$/.test(convite) ? convite : null;

  return (
    <LoginForm
      next={invitation ? `/convite/${invitation}` : "/inicio"}
      passwordChanged={senha === "alterada"}
    />
  );
}
