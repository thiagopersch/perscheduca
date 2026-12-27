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
import { MIN_PASSWORD_LENGTH, resetSchema, type ResetInput } from "@/modules/identity/schemas";

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetInput>({ resolver: zodResolver(resetSchema) });

  const submit = handleSubmit(async ({ password }) => {
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (error) {
      setResult({ ok: false, message: "Este link não vale mais. Peça um novo." });
      return;
    }
    router.replace("/login?senha=alterada");
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>Criar nova senha</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} method="post" className="grid gap-4" noValidate>
          <Feedback result={result} />
          <TextField
            id="password"
            label="Nova senha"
            type="password"
            autoComplete="new-password"
            hint={`Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`}
            error={errors.password?.message}
            {...register("password")}
          />
          <TextField
            id="confirmation"
            label="Repita a nova senha"
            type="password"
            autoComplete="new-password"
            error={errors.confirmation?.message}
            {...register("confirmation")}
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvando..." : "Salvar senha"}
          </Button>
          <Button asChild variant="link">
            <Link href="/recuperar-senha">Pedir novo link</Link>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
