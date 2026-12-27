"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Controller, useForm, useWatch } from "react-hook-form";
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
import { SCHOOL_SCOPED_ROLES } from "@/lib/authorization";
import type { ActionResult } from "@/lib/action-result";
import { ROLE_LABELS } from "@/modules/identity/permissions";
import { inviteSchema, type InviteInput } from "@/modules/identity/schemas";
import { inviteAction } from "./actions";

export function InviteForm({ schools }: { schools: { id: string; name: string }[] }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput, unknown, z.output<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", schoolIds: [] },
  });
  const role = useWatch({ control, name: "role" });

  const submit = handleSubmit(async (data) => {
    setResult(null);
    const response = await inviteAction(data);
    setResult(response);
    if (response.ok) reset({ email: "", role: data.role, schoolIds: [] });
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
          {role && SCHOOL_SCOPED_ROLES.includes(role) && (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">Escolas</legend>
              {schools.length === 0 && (
                <p className="text-sm text-muted-foreground">Cadastre uma escola antes.</p>
              )}
              {schools.map((school) => (
                <label key={school.id} className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5"
                    value={school.id}
                    {...register("schoolIds")}
                  />
                  {school.name}
                </label>
              ))}
              {errors.schoolIds && (
                <p className="text-sm text-destructive">{errors.schoolIds.message}</p>
              )}
            </fieldset>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Enviando..." : "Enviar convite"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
