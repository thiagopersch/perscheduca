"use server";

import { revalidatePath } from "next/cache";
import { toFailure } from "@/lib/action-result";
import { DomainError } from "@/lib/errors";
import { requireActor } from "@/lib/session";
import { importStudents } from "@/modules/enrollment/service";

export async function importAction(formData: FormData) {
  const actor = await requireActor();
  try {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new DomainError("invalid_file", "Escolha o arquivo.");
    }
    const report = await importStudents(
      actor,
      String(formData.get("schoolId")),
      { name: file.name, content: Buffer.from(await file.arrayBuffer()) },
      { confirm: formData.get("confirm") === "true" },
    );
    if (report.imported) revalidatePath("/alunos");
    return { ok: true as const, report };
  } catch (error) {
    return toFailure(error) as { ok: false; message: string };
  }
}
