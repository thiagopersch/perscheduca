"use client";

import { useState } from "react";
import { saveSubscription } from "@/app/actions/family";
import { Feedback } from "@/components/forms";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

export function PushButton({ publicKey }: { publicKey: string }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, setPending] = useState(false);

  async function activate() {
    setPending(true);
    try {
      await navigator.serviceWorker.register("/serwist/sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      setResult(await saveSubscription(subscription.toJSON()));
    } catch {
      setResult({ ok: false, message: "O navegador não permitiu os avisos." });
    }
    setPending(false);
  }

  return (
    <div className="grid justify-items-start gap-2">
      <Button type="button" variant="outline" disabled={pending} onClick={activate}>
        {pending ? "Aguarde..." : "Receber avisos neste aparelho"}
      </Button>
      <Feedback result={result} />
    </div>
  );
}
