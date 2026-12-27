"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Feedback, TextField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult } from "@/lib/action-result";
import { authClient } from "@/lib/auth-client";
import { recoverSchema, type RecoverInput } from "@/modules/identity/schemas";

export default function Page() {
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecoverInput>({ resolver: zodResolver(recoverSchema) });

  const submit = handleSubmit(async ({ email }) => {
    const { error } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/redefinir-senha",
    });
    setResult(
      error
        ? { ok: false, message: "Não foi possível enviar. Espere um minuto e tente de novo." }
        : {
            ok: true,
            message: "Se este e-mail tiver uma conta, você receberá o link em alguns minutos.",
          },
    );
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Recuperar senha</h1>
        </CardTitle>
        <CardDescription>Enviaremos um link para você criar uma nova senha.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} method="post" className="grid gap-4" noValidate>
          <Feedback result={result} />
          <TextField
            id="email"
            label="E-mail"
            type="email"
            autoComplete="username"
            error={errors.email?.message}
            {...register("email")}
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Enviando..." : "Enviar link"}
          </Button>
          <Button asChild variant="link">
            <Link href="/login">Voltar para o login</Link>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
