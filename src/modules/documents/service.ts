import "server-only";
import { z } from "zod";
import { recordAction } from "@/lib/audit";
import { authorize, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { getQueue } from "@/lib/queue";
import { putFile, signedDownloadUrl } from "@/lib/storage";
import { withTenant } from "@/lib/tenant";
import { requireClassGroup } from "@/modules/academic/service";
import { buildReportCard, getReportCard, type ReportCard } from "@/modules/assessment/service";
import { getStudentRecord } from "@/modules/enrollment/service";
import { getFamilyReportCard } from "@/modules/family/service";
import { renderDeclaration, renderReportCards, renderTranscript } from "./pdf";

export const BATCH_QUEUE = "report-card-batch";

export const documentKind = z.enum(["report-card", "declaration", "transcript"]);

/* Boletim e declaração usam o id da matrícula; o histórico, o do aluno. */
export async function issueDocument(actor: Actor, kind: unknown, id: unknown) {
  const type = documentKind.parse(kind);
  const target = z.uuid().parse(id);
  if (actor.role === "FAMILY" && type === "report-card") {
    const card = await getFamilyReportCard(actor, target);
    const content = await renderReportCards([card]);
    await withTenant(actor.tenantId, (tx) =>
      recordAction(tx, actor, "document.issued", "Enrollment", target, { type }),
    );
    return { filename: "boletim.pdf", content };
  }
  authorize(actor, "enrollment.manage");
  let file: { filename: string; content: Buffer };
  if (type === "transcript") {
    /* Só as matrículas que o perfil pode ver. */
    const record = await getStudentRecord(actor, target);
    if (record.enrollments.length === 0) {
      throw new DomainError("no_enrollment", "Este aluno ainda não tem matrícula.");
    }
    const cards = await withTenant(actor.tenantId, async (tx) => {
      const built: ReportCard[] = [];
      for (const enrollment of [...record.enrollments].reverse()) {
        built.push(await buildReportCard(tx, enrollment.id));
      }
      return built;
    });
    file = { filename: "historico.pdf", content: await renderTranscript(cards) };
  } else {
    const card = await getReportCard(actor, target);
    if (type === "declaration") {
      if (card.enrollment.status !== "ACTIVE") {
        throw new DomainError("not_active", "A matrícula não está ativa.");
      }
      file = { filename: "declaracao.pdf", content: await renderDeclaration(card) };
    } else {
      file = { filename: "boletim.pdf", content: await renderReportCards([card]) };
    }
  }
  await withTenant(actor.tenantId, (tx) =>
    recordAction(tx, actor, "document.issued", "Student", target, { type }),
  );
  return file;
}

const batchKey = (tenantId: string, batchId: string) => `${tenantId}/boletins/${batchId}.pdf`;

/* Boletins da turma inteira, gerados em segundo plano. */
export async function requestBatch(actor: Actor, classGroupId: string) {
  authorize(actor, "enrollment.manage");
  const batch = await withTenant(actor.tenantId, async (tx) => {
    await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
    const created = await tx.documentBatch.create({
      data: { tenantId: actor.tenantId, classGroupId, requestedById: actor.userId },
    });
    await recordAction(tx, actor, "document.batch_requested", "DocumentBatch", created.id);
    return created;
  });
  const queue = await getQueue();
  await queue.createQueue(BATCH_QUEUE);
  await queue.send(BATCH_QUEUE, { tenantId: actor.tenantId, batchId: batch.id });
  return batch.id;
}

/* Roda no processo da fila, com os ids gravados pelo próprio servidor. */
export async function processBatch(tenantId: string, batchId: string) {
  try {
    const cards = await withTenant(
      tenantId,
      async (tx) => {
        const batch = await tx.documentBatch.findUniqueOrThrow({ where: { id: batchId } });
        const enrollments = await tx.enrollment.findMany({
          where: { classGroupId: batch.classGroupId, status: "ACTIVE" },
          orderBy: { student: { name: "asc" } },
          select: { id: true },
        });
        const built: ReportCard[] = [];
        for (const { id } of enrollments) built.push(await buildReportCard(tx, id));
        return built;
      },
      { timeout: 60_000 },
    );
    if (cards.length === 0) throw new DomainError("empty", "Turma sem alunos.");
    await putFile(
      tenantId,
      batchKey(tenantId, batchId),
      await renderReportCards(cards),
      "application/pdf",
    );
    await setStatus(tenantId, batchId, "DONE");
  } catch (error) {
    await setStatus(tenantId, batchId, "FAILED");
    throw error;
  }
}

function setStatus(tenantId: string, batchId: string, status: "DONE" | "FAILED") {
  return withTenant(tenantId, (tx) =>
    tx.documentBatch.update({ where: { id: batchId }, data: { status } }),
  );
}

export async function listBatches(actor: Actor, classGroupId: string) {
  authorize(actor, "enrollment.manage");
  return withTenant(actor.tenantId, async (tx) => {
    await requireClassGroup(tx, actor, "enrollment.manage", classGroupId);
    return tx.documentBatch.findMany({
      where: { classGroupId },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
  });
}

export async function getBatchUrl(actor: Actor, batchId: unknown) {
  authorize(actor, "enrollment.manage");
  const id = z.uuid().parse(batchId);
  await withTenant(actor.tenantId, async (tx) => {
    const batch = await tx.documentBatch.findUnique({ where: { id } });
    if (!batch || batch.status !== "DONE") {
      throw new DomainError("not_found", "Arquivo não disponível.");
    }
    await requireClassGroup(tx, actor, "enrollment.manage", batch.classGroupId);
    await recordAction(tx, actor, "document.batch_downloaded", "DocumentBatch", id);
  });
  return signedDownloadUrl(actor.tenantId, batchKey(actor.tenantId, id), "boletins.pdf");
}
