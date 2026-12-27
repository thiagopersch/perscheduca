"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Feedback, TextField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult } from "@/lib/action-result";
import { authClient } from "@/lib/auth-client";
import { loginSchema, type LoginInput } from "@/modules/identity/schemas";

export function LoginForm({ next, passwordChanged }: { next: string; passwordChanged: boolean }) {
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(
    passwordChanged ? { ok: true, message: "Senha alterada. Entre com a nova senha." } : null,
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const submit = handleSubmit(async (data) => {
    setResult(null);
    const { error } = await authClient.signIn.email(data);
    if (error) {
      setResult({
        ok: false,
        message:
          error.status === 429
            ? "Muitas tentativas. Espere um minuto e tente de novo."
            : "E-mail ou senha incorretos. Confira ou use “Esqueci minha senha”.",
      });
      return;
    }
    router.replace(next);
    router.refresh();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Entrar</h1>
        </CardTitle>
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
          <TextField
            id="password"
            label="Senha"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register("password")}
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Entrando..." : "Entrar"}
          </Button>
          <Button asChild variant="link">
            <Link href="/recuperar-senha">Esqueci minha senha</Link>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
