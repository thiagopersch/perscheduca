"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function PageError({ retry }: { retry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Não foi possível carregar esta página</AlertTitle>
      <AlertDescription>
        <p>Verifique sua conexão e tente de novo. Se continuar, avise a secretaria.</p>
        <Button variant="outline" className="mt-3" onClick={() => retry()}>
          Tentar de novo
        </Button>
      </AlertDescription>
    </Alert>
  );
}
