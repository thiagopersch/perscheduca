import { toFailure } from "@/lib/action-result";
import { toCsv } from "@/lib/csv";
import { getAccess } from "@/lib/session";
import { getReconciliation } from "@/modules/finance/service";

export async function GET(request: Request) {
  const access = await getAccess();
  if (!access?.actor) return new Response("Entre de novo.", { status: 401 });
  try {
    const month = new URL(request.url).searchParams.get("mes");
    const report = await getReconciliation(access.actor, month);
    const csv = toCsv([
      ["Data", "Aluno", "Cobrança", "Valor", "Situação"],
      ...report.payments.map((item) => [
        item.paidOn,
        item.student,
        item.chargeId,
        item.amount.replace(".", ","),
        item.divergent ? "sem baixa" : "baixada",
      ]),
    ]);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="conciliacao-${report.month}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return new Response(toFailure(error).message, { status: 400 });
  }
}
