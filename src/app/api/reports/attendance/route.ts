import { toFailure } from "@/lib/action-result";
import { toCsv } from "@/lib/csv";
import { getAccess } from "@/lib/session";
import { getAttendanceReport } from "@/modules/reports/service";

export async function GET(request: Request) {
  const access = await getAccess();
  if (!access?.actor) return new Response("Entre de novo.", { status: 401 });
  try {
    const month = new URL(request.url).searchParams.get("mes");
    const report = await getAttendanceReport(access.actor, month);
    const csv = toCsv([
      ["NIS", "Aluno", "Escola", "Turma", "Frequência (%)", "Mínimo (%)"],
      ...report.rows.map((row) => [
        row.nis,
        row.name,
        row.school,
        row.className,
        row.percent?.replace(".", ",") ?? "",
        String(row.minimum),
      ]),
    ]);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="frequencia-${report.month}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return new Response(toFailure(error).message, { status: 400 });
  }
}
