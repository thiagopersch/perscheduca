/* Leitura e validação da planilha de alunos. Não acessa o banco. */
import { z } from "zod";
import { readSpreadsheet, slug, type LineError } from "@/lib/spreadsheet";
import { guardianSchema, studentSchema, type Relationship } from "./schemas";

export { MAX_BYTES, MAX_ROWS, type LineError } from "@/lib/spreadsheet";

export const COLUMNS = [
  "nome",
  "data_nascimento",
  "cpf",
  "codigo",
  "responsavel_nome",
  "parentesco",
  "responsavel_cpf",
  "responsavel_telefone",
  "responsavel_email",
] as const;

type Column = (typeof COLUMNS)[number];
export type RawRow = Record<Column, string>;
export type ParsedRow = {
  line: number;
  student: Omit<z.output<typeof studentSchema>, "schoolId">;
  guardian: z.output<typeof guardianSchema> | null;
};

const RELATIONSHIP_BY_WORD: Record<string, Relationship> = {
  mae: "MOTHER",
  pai: "FATHER",
  avo: "GRANDPARENT",
  responsavel: "LEGAL_GUARDIAN",
  responsavel_legal: "LEGAL_GUARDIAN",
  outro: "OTHER",
};

export function readRows(file: Buffer, fileName: string) {
  return readSpreadsheet(file, fileName, COLUMNS, ["nome", "data_nascimento"]);
}

function toIsoDate(value: string): string {
  const brazilian = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!brazilian) return value;
  const [, day, month, year] = brazilian;
  return `${year}-${month?.padStart(2, "0")}-${day?.padStart(2, "0")}`;
}

const FIELD_LABELS: Record<string, string> = {
  name: "nome",
  birthDate: "data de nascimento",
  relationship: "parentesco",
  cpf: "CPF",
  code: "código",
  email: "e-mail",
  phone: "telefone",
};

function messages(line: number, error: z.ZodError, prefix = ""): LineError[] {
  return error.issues.map((issue) => ({
    line,
    message: `${prefix}${FIELD_LABELS[String(issue.path[0])] ?? "linha"}: ${issue.message}`,
  }));
}

export function validateRows(rows: { line: number; values: RawRow }[], schoolId: string) {
  const parsed: ParsedRow[] = [];
  const errors: LineError[] = [];
  const seen = new Map<string, number>();

  for (const { line, values } of rows) {
    const student = studentSchema.safeParse({
      schoolId,
      name: values.nome,
      birthDate: toIsoDate(values.data_nascimento),
      cpf: values.cpf,
      code: values.codigo,
    });
    const guardian = values.responsavel_nome
      ? guardianSchema.safeParse({
          name: values.responsavel_nome,
          relationship: RELATIONSHIP_BY_WORD[slug(values.parentesco)],
          cpf: values.responsavel_cpf,
          phone: values.responsavel_telefone,
          email: values.responsavel_email,
        })
      : null;

    if (!student.success) errors.push(...messages(line, student.error));
    if (guardian && !guardian.success) {
      errors.push(...messages(line, guardian.error, "responsável, "));
    }
    if (!student.success || (guardian && !guardian.success)) continue;

    const { name, birthDate, cpf, code } = student.data;
    let repeated = false;
    for (const key of studentKeys({ name, birthDate, cpf, code })) {
      const first = seen.get(key.value);
      if (first) {
        errors.push({ line, message: `${key.label} repetido da linha ${first}.` });
        repeated = true;
      } else seen.set(key.value, line);
    }
    if (repeated) continue;
    parsed.push({
      line,
      student: { name, birthDate, cpf, code, email: null, nis: null },
      guardian: guardian?.data ?? null,
    });
  }
  return { parsed, errors };
}

/* O que identifica um aluno já cadastrado. */
export function studentKeys(student: {
  name: string;
  birthDate: Date;
  cpf: string | null;
  code: string | null;
}) {
  const keys = [
    {
      label: "Nome e nascimento",
      value: `n:${slug(student.name)}:${student.birthDate.toISOString().slice(0, 10)}`,
    },
  ];
  if (student.cpf) keys.push({ label: "CPF", value: `c:${student.cpf}` });
  if (student.code) keys.push({ label: "Código", value: `k:${student.code}` });
  return keys;
}
