/* Leitura e validação da planilha de alunos. Não acessa o banco. */
import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import { z } from "zod";
import { DomainError } from "@/lib/errors";
import { guardianSchema, studentSchema, type Relationship } from "./schemas";

export const MAX_ROWS = 2000;
export const MAX_BYTES = 900 * 1024;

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
export type LineError = { line: number; message: string };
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

const slug = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

const invalidFile = (message: string) => new DomainError("invalid_file", message);

function cellText(value: unknown, column: Column | undefined): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  /* O Excel guarda CPF como número e perde os zeros à esquerda. */
  if (typeof value === "number" && (column === "cpf" || column === "responsavel_cpf")) {
    return text.padStart(11, "0");
  }
  return text;
}

async function readCells(file: Buffer, fileName: string): Promise<unknown[][]> {
  if (/\.xlsx$/i.test(fileName)) {
    try {
      return await readSheet(file);
    } catch {
      throw invalidFile("Não foi possível ler a planilha.");
    }
  }
  if (!/\.csv$/i.test(fileName)) throw invalidFile("Envie um arquivo .csv ou .xlsx.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    /* O Excel em português costuma salvar CSV em Windows-1252. */
    text = new TextDecoder("windows-1252").decode(file);
  }
  return Papa.parse<string[]>(text, { skipEmptyLines: "greedy" }).data;
}

/* Devolve uma linha por registro, com o número da linha na planilha. */
export async function readRows(file: Buffer, fileName: string) {
  if (file.byteLength > MAX_BYTES) throw invalidFile("O arquivo passa de 900 KB.");
  const [header, ...body] = await readCells(file, fileName);
  const columns = (header ?? []).map((cell) => slug(cellText(cell, undefined)));
  const missing = ["nome", "data_nascimento"].filter((column) => !columns.includes(column));
  if (missing.length) throw invalidFile(`Falta a coluna ${missing.join(" e ")}. Use o modelo.`);

  const rows = body
    .map((cells, index) => {
      const values = Object.fromEntries(
        COLUMNS.map((column) => [column, cellText(cells[columns.indexOf(column)], column)]),
      ) as RawRow;
      return { line: index + 2, values };
    })
    .filter(({ values }) => Object.values(values).some(Boolean));
  if (rows.length === 0) throw invalidFile("A planilha não tem nenhuma linha preenchida.");
  if (rows.length > MAX_ROWS) throw invalidFile(`Envie no máximo ${MAX_ROWS} linhas por vez.`);
  return rows;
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
