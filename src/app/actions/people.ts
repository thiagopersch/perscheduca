"use server";

import { runAction } from "@/lib/run-action";
import * as identity from "@/modules/identity/service";

export async function removeMembership(membershipId: string) {
  return runAction("Acesso retirado.", (actor) =>
    identity.removeMembership(actor, { membershipId }),
  );
}

export async function removeMembershipSchool(membershipId: string, schoolId: string) {
  return runAction("Escola retirada.", (actor) =>
    identity.removeMembershipSchool(actor, { membershipId, schoolId }),
  );
}
