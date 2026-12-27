import { redirect } from "next/navigation";
import { requireActor } from "@/lib/session";
import { ROLE_HOME } from "@/modules/identity/permissions";

export default async function Page() {
  const actor = await requireActor();
  redirect(ROLE_HOME[actor.role]);
}
