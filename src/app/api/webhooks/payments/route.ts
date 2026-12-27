import { toFailure } from "@/lib/action-result";
import { DomainError } from "@/lib/errors";
import { handlePaymentWebhook } from "@/modules/finance/service";

/* Sem sessão: quem autentica é a assinatura do corpo. */
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 10_000) return new Response(null, { status: 413 });
  try {
    const result = await handlePaymentWebhook(body, request.headers.get("x-signature") ?? "");
    return Response.json({ result });
  } catch (error) {
    if (error instanceof DomainError && error.code === "forbidden") {
      return new Response(null, { status: 401 });
    }
    toFailure(error);
    return new Response(null, { status: 422 });
  }
}
