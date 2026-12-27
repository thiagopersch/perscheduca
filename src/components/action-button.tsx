"use client";

import { useState, useTransition } from "react";
import { Feedback } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

export function ActionButton({
  action,
  label,
}: {
  action: () => Promise<ActionResult>;
  label: string;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await action()))}
      >
        {pending ? "Aguarde..." : label}
      </Button>
      <Feedback result={result} />
    </div>
  );
}
