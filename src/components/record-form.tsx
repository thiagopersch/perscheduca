"use client";

import { useState } from "react";
import { useForm, type FieldValues } from "react-hook-form";
import { Feedback, TextField } from "@/components/forms";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/action-result";

type Option = { value: string; label: string };

export type FieldConfig = { name: string; label: string; hint?: string } & (
  | { type?: "text" | "email" | "date" | "number" | "tel" | "url" | "password" }
  | { type: "select"; options: Option[] }
  | { type: "textarea" }
  | { type: "checkboxes"; options: Option[] }
);

/* Formulário de cadastro. A validação é a do serviço, no servidor. */
export function RecordForm({
  title,
  fields,
  action,
  submitLabel,
  defaultValues,
  resetOnSuccess = false,
  confirmation,
}: {
  title: string;
  fields: FieldConfig[];
  action: (data: unknown) => Promise<ActionResult>;
  submitLabel: string;
  defaultValues?: FieldValues;
  resetOnSuccess?: boolean;
  confirmation?: { title: string; description: string };
}) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    resetField,
    formState: { isSubmitting },
  } = useForm<FieldValues>({ defaultValues });

  const submit = handleSubmit(async (data) => {
    setResult(null);
    for (const field of fields) {
      if (field.type !== "checkboxes") continue;
      /* Com uma única opção o navegador devolve texto ou false. */
      data[field.name] = [data[field.name] ?? []].flat().filter(Boolean);
    }
    const response = await action(data);
    setResult(response);
    if (response.ok && resetOnSuccess) reset();
    /* Senha enviada não fica na tela. */
    else if (response.ok) {
      for (const field of fields) if (field.type === "password") resetField(field.name);
    }
  });

  const errorOf = (name: string) =>
    result && !result.ok ? result.fieldErrors?.[name]?.[0] : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} method="post" className="grid gap-4" noValidate>
          <Feedback result={result} />
          {fields.map((field) => {
            const id = `${title}-${field.name}`.replace(/\W+/g, "-");
            const error = errorOf(field.name);
            if (field.type === "checkboxes") {
              return (
                <fieldset key={field.name} className="grid gap-1">
                  <legend className="mb-1 text-sm font-medium">{field.label}</legend>
                  {field.options.length === 0 && (
                    <p className="text-sm text-muted-foreground">Nada cadastrado ainda.</p>
                  )}
                  {field.options.map((option) => (
                    <label key={option.value} className="flex min-h-11 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-5"
                        value={option.value}
                        {...register(field.name)}
                      />
                      {option.label}
                    </label>
                  ))}
                  {error && <p className="text-sm text-destructive">{error}</p>}
                </fieldset>
              );
            }
            if (field.type === "textarea") {
              return (
                <label key={field.name} className="grid gap-2 text-sm font-medium">
                  {field.label}
                  <textarea
                    className="min-h-24 rounded-md border bg-background p-3 text-base font-normal"
                    {...register(field.name)}
                  />
                </label>
              );
            }
            if (field.type === "select") {
              return (
                <div key={field.name} className="grid gap-2">
                  <Label htmlFor={id}>{field.label}</Label>
                  <select
                    id={id}
                    className="h-11 w-full rounded-lg border border-input bg-background px-3"
                    aria-invalid={Boolean(error)}
                    {...register(field.name)}
                  >
                    <option value="">Escolha...</option>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                </div>
              );
            }
            return (
              <TextField
                key={field.name}
                id={id}
                label={field.label}
                type={field.type ?? "text"}
                hint={field.hint}
                error={error}
                autoComplete={field.type === "password" ? "new-password" : "off"}
                {...register(field.name)}
              />
            );
          })}
          {confirmation ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" disabled={isSubmitting}>
                  {isSubmitting ? "Salvando..." : submitLabel}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{confirmation.title}</AlertDialogTitle>
                  <AlertDialogDescription>{confirmation.description}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Voltar</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => void submit()}>
                    {submitLabel}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : submitLabel}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
