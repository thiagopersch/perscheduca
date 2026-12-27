import { DomainError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { requireActor } from "@/lib/session";
import { exportStudentData } from "@/modules/privacy/service";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/students/[studentId]/export">,
) {
  const actor = await requireActor();
  const { studentId } = await params;
  try {
    const data = await exportStudentData(actor, studentId);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="dados-do-aluno.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof DomainError) {
      return new Response(error.message, { status: error.code === "forbidden" ? 403 : 404 });
    }
    logger.error("privacy.export_failed", describeError(error));
    return new Response("Não foi possível exportar.", { status: 500 });
  }
}
