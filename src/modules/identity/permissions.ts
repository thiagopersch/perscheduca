import type { Role } from "@/generated/prisma/enums";

/* "own": só o que é da própria pessoa (suas turmas, disciplinas ou alunos). */
export type Scope = "all" | "own";

export const PERMISSIONS = {
  /* Matriz da seção 5 do plano. */
  /* Só o admin cria escolas: a direção atua apenas nas suas. */
  "school.create": { NETWORK_ADMIN: "all" },
  /* Cursos, séries e disciplinas valem para a rede toda. */
  "catalog.manage": { NETWORK_ADMIN: "all" },
  "school.configure": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all" },
  "enrollment.manage": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all", SECRETARY: "all" },
  "gradebook.write": { TEACHER: "own" },
  "gradebook.correct": { SCHOOL_MANAGEMENT: "all" },
  /* Fechar e reabrir período. */
  "period.close": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all" },
  "reportCard.read": {
    NETWORK_ADMIN: "all",
    SCHOOL_MANAGEMENT: "all",
    SECRETARY: "all",
    TEACHER: "own",
    FAMILY: "own",
  },
  /* Professor registra para os seus alunos; a direção, para os das escolas dela. */
  "occurrence.write": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all", TEACHER: "own" },
  "announcement.write": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all" },
  /* Planos, contratos e cobranças. A secretaria não acessa. */
  "finance.manage": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all" },
  /* LGPD. A anonimização não tem volta: só o admin da rede. */
  "lgpd.export": { NETWORK_ADMIN: "all", SCHOOL_MANAGEMENT: "all" },
  "lgpd.anonymize": { NETWORK_ADMIN: "all" },
  /* Portal do responsável e do aluno. */
  "family.portal": { FAMILY: "own" },
  /* Não está na matriz: mais restrito até a regra ser confirmada. */
  "invitations.manage": { NETWORK_ADMIN: "all" },
  /* E-mail, arquivos, push e pagamento da rede: têm segredos, só o admin. */
  "settings.manage": { NETWORK_ADMIN: "all" },
} as const satisfies Record<string, Partial<Record<Role, Scope>>>;

export type Permission = keyof typeof PERMISSIONS;

export function scopeFor(role: Role, permission: Permission): Scope | null {
  const roles: Partial<Record<Role, Scope>> = PERMISSIONS[permission];
  return roles[role] ?? null;
}

export function can(role: Role, permission: Permission): boolean {
  return scopeFor(role, permission) !== null;
}

export const ROLE_LABELS: Record<Role, string> = {
  NETWORK_ADMIN: "Administração da rede",
  SCHOOL_MANAGEMENT: "Direção e coordenação",
  SECRETARY: "Secretaria",
  TEACHER: "Professor",
  FAMILY: "Responsável ou aluno",
};

export const ROLE_HOME: Record<Role, "/gestao" | "/secretaria" | "/professor" | "/familia"> = {
  NETWORK_ADMIN: "/gestao",
  SCHOOL_MANAGEMENT: "/gestao",
  SECRETARY: "/secretaria",
  TEACHER: "/professor",
  FAMILY: "/familia",
};
