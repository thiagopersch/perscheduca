"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Feedback, TextField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult } from "@/lib/action-result";
import { authClient } from "@/lib/auth-client";
import {
  MIN_PASSWORD_LENGTH,
  newAccountSchema,
  type NewAccountInput,
} from "@/modules/identity/schemas";
import { acceptInvitationAction } from "./actions";

export function AcceptForm({
  token,
  title,
  description,
  needsAccount,
}: {
  token: string;
  title: string;
  description: string;
  needsAccount: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewAccountInput>({
    resolver: needsAccount ? zodResolver(newAccountSchema) : undefined,
  });

  const submit = handleSubmit(async (data) => {
    const response = await acceptInvitationAction(token, data);
    if (!response.ok) {
      setResult(response);
      return;
    }
    if (response.email) {
      await authClient.signIn.email({ email: response.email, password: data.password });
    }
    router.replace("/inicio");
    router.refresh();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} method="post" className="grid gap-4" noValidate>
          <Feedback result={result} />
          {needsAccount && (
            <>
              <TextField
                id="name"
                label="Seu nome completo"
                autoComplete="name"
                error={errors.name?.message}
                {...register("name")}
              />
              <TextField
                id="password"
                label="Crie uma senha"
                type="password"
                autoComplete="new-password"
                hint={`Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`}
                error={errors.password?.message}
                {...register("password")}
              />
            </>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Aceitando..." : "Aceitar convite"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
