"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Feedback, TextField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Role } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/action-result";
import { ROLE_LABELS } from "@/modules/identity/permissions";
import { inviteSchema, type InviteInput } from "@/modules/identity/schemas";
import { inviteAction } from "./actions";

export function InviteForm() {
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({ resolver: zodResolver(inviteSchema), defaultValues: { email: "" } });

  const submit = handleSubmit(async (data) => {
    setResult(null);
    const response = await inviteAction(data);
    setResult(response);
    if (response.ok) reset({ email: "", role: data.role });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Convidar pessoa</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} method="post" className="grid gap-4" noValidate>
          <Feedback result={result} />
          <TextField
            id="email"
            label="E-mail da pessoa"
            type="email"
            autoComplete="off"
            error={errors.email?.message}
            {...register("email")}
          />
          <div className="grid gap-2">
            <Label htmlFor="role">Perfil</Label>
            <Controller
              control={control}
              name="role"
              render={({ field }) => (
                <Select value={field.value ?? ""} onValueChange={field.onChange}>
                  <SelectTrigger id="role" className="w-full" aria-invalid={Boolean(errors.role)}>
                    <SelectValue placeholder="Escolha um perfil" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(Role).map((role) => (
                      <SelectItem key={role} value={role} className="min-h-11">
                        {ROLE_LABELS[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.role && <p className="text-sm text-destructive">{errors.role.message}</p>}
          </div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Enviando..." : "Enviar convite"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
