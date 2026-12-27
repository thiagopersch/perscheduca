"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { selectMembership } from "@/modules/identity/service";

export async function selectMembershipAction(formData: FormData) {
  const { user, sessionId } = await requireAccess();
  await selectMembership(user.id, sessionId, { membershipId: formData.get("membershipId") });
  redirect("/inicio");
}
