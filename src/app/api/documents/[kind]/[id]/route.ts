import { toFailure } from "@/lib/action-result";
import { getAccess } from "@/lib/session";
import { getBatchUrl, issueDocument } from "@/modules/documents/service";

/* PDF na hora; para o lote pronto, redireciona para a URL assinada. */
export async function GET(_request: Request, context: RouteContext<"/api/documents/[kind]/[id]">) {
  const access = await getAccess();
  if (!access?.actor) return new Response("Entre de novo.", { status: 401 });
  const { kind, id } = await context.params;
  try {
    if (kind === "batch") {
      return Response.redirect(await getBatchUrl(access.actor, id), 302);
    }
    const { filename, content } = await issueDocument(access.actor, kind, id);
    return new Response(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const failure = toFailure(error);
    return new Response(failure.message, {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
