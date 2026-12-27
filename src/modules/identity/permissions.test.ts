import { describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { can, PERMISSIONS, scopeFor, type Permission } from "./permissions";

function allowed(permission: Permission) {
  return Object.values(Role).filter((role) => can(role, permission));
}

describe("matriz de permissões (seção 5 do plano)", () => {
  it.each<[Permission, Role[]]>([
    ["school.create", ["NETWORK_ADMIN"]],
    ["catalog.manage", ["NETWORK_ADMIN"]],
    ["school.configure", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]],
    ["enrollment.manage", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]],
    ["gradebook.write", ["TEACHER"]],
    ["gradebook.correct", ["SCHOOL_MANAGEMENT"]],
    ["period.close", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]],
    ["occurrence.write", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "TEACHER"]],
    ["announcement.write", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]],
    ["family.portal", ["FAMILY"]],
    ["lgpd.export", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]],
    ["lgpd.anonymize", ["NETWORK_ADMIN"]],
    ["finance.manage", ["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]],
    ["reportCard.read", Object.values(Role)],
    ["invitations.manage", ["NETWORK_ADMIN"]],
    ["settings.manage", ["NETWORK_ADMIN"]],
  ])("%s", (permission, roles) => {
    expect(allowed(permission)).toEqual(roles);
  });

  it("cobre todas as permissões declaradas", () => {
    expect(Object.keys(PERMISSIONS)).toHaveLength(16);
  });

  it("limita professor e família ao que é deles", () => {
    expect(scopeFor("TEACHER", "reportCard.read")).toBe("own");
    expect(scopeFor("FAMILY", "reportCard.read")).toBe("own");
    expect(scopeFor("TEACHER", "gradebook.write")).toBe("own");
    expect(scopeFor("SECRETARY", "reportCard.read")).toBe("all");
  });
});
