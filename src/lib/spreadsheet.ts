/* Leitura de planilhas CSV e XLSX usada pelas importações. Não acessa o banco. */
import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import { DomainError } from "@/lib/errors";

export const MAX_ROWS = 2000;
export const MAX_BYTES = 900 * 1024;

export type LineError = { line: number; message: string };

export const slug = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

const invalidFile = (message: string) => new DomainError("invalid_file", message);

function cellText(value: unknown, column: string | undefined): string {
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
export async function readSpreadsheet<Column extends string>(
  file: Buffer,
  fileName: string,
  columns: readonly Column[],
  required: readonly Column[],
) {
  if (file.byteLength > MAX_BYTES) throw invalidFile("O arquivo passa de 900 KB.");
  const [header, ...body] = await readCells(file, fileName);
  const found = (header ?? []).map((cell) => slug(cellText(cell, undefined)));
  const missing = required.filter((column) => !found.includes(column));
  if (missing.length) throw invalidFile(`Falta a coluna ${missing.join(" e ")}. Use o modelo.`);

  const rows = body
    .map((cells, index) => {
      const values = Object.fromEntries(
        columns.map((column) => [column, cellText(cells[found.indexOf(column)], column)]),
      ) as Record<Column, string>;
      return { line: index + 2, values };
    })
    .filter(({ values }) => Object.values(values).some(Boolean));
  if (rows.length === 0) throw invalidFile("A planilha não tem nenhuma linha preenchida.");
  if (rows.length > MAX_ROWS) throw invalidFile(`Envie no máximo ${MAX_ROWS} linhas por vez.`);
  return rows;
}
