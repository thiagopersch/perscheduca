import type { LineError } from "@/lib/spreadsheet";

export type ImportReport = {
  imported: boolean;
  total: number;
  errorCount: number;
  errors: LineError[];
  sample: { line: number; name: string; guardian?: string }[];
};

export type ImportResult = { ok: true; report: ImportReport } | { ok: false; message: string };
