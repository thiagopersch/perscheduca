"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    /* Telas guardadas para uso sem conexão não ficam no aparelho. */
    if ("caches" in window) await caches.delete("pages");
    router.replace("/login");
    router.refresh();
  }

  return (
    <Button variant="outline" onClick={signOut} disabled={pending}>
      {pending ? "Saindo..." : "Sair"}
    </Button>
  );
}
