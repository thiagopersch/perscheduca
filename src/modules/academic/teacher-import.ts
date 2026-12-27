/* Planilha de professores: leitura e validação. Não acessa o banco. */
import { readSpreadsheet, slug, type LineError } from "@/lib/spreadsheet";
import { teacherSchema } from "./schemas";

export const TEACHER_COLUMNS = ["nome", "email", "disciplinas"] as const;

export type TeacherRow = {
  line: number;
  name: string;
  email: string | null;
  subjectIds: string[];
};

export function readTeacherRows(file: Buffer, fileName: string) {
  return readSpreadsheet(file, fileName, TEACHER_COLUMNS, ["nome"]);
}

const fields = teacherSchema.pick({ name: true, email: true });

export function validateTeacherRows(
  rows: Awaited<ReturnType<typeof readTeacherRows>>,
  /* Disciplinas e professores que já existem. */
  existing: {
    subjects: { id: string; name: string }[];
    teachers: { name: string; email: string | null; inSchool: boolean }[];
  },
) {
  const parsed: TeacherRow[] = [];
  const errors: LineError[] = [];
  const subjects = new Map(existing.subjects.map((item) => [slug(item.name), item.id]));
  const emails = new Set(existing.teachers.flatMap((item) => item.email?.toLowerCase() ?? []));
  /* Sem e-mail, o nome é o que evita cadastrar duas vezes na mesma escola. */
  const names = new Set(
    existing.teachers.filter((item) => item.inSchool).map((item) => slug(item.name)),
  );

  for (const { line, values } of rows) {
    const result = fields.safeParse({ name: values.nome, email: values.email });
    if (!result.success) {
      errors.push(
        ...result.error.issues.map((issue) => ({
          line,
          message: `${issue.path[0] === "email" ? "e-mail" : "nome"}: ${issue.message}`,
        })),
      );
      continue;
    }
    const { name, email } = result.data;
    const wanted = values.disciplinas
      .split(";")
      .map((item) => item.trim())
      .filter(Boolean);
    const unknown = wanted.filter((item) => !subjects.has(slug(item)));
    if (unknown.length) {
      errors.push({ line, message: `disciplina não cadastrada: ${unknown.join(", ")}.` });
      continue;
    }
    const key = email ? email.toLowerCase() : slug(name);
    const taken = email ? emails : names;
    if (taken.has(key)) {
      errors.push({
        line,
        message: email
          ? "e-mail: já usado por outro professor ou repetido na planilha."
          : "nome: já existe um professor com este nome. Informe o e-mail.",
      });
      continue;
    }
    taken.add(key);
    parsed.push({
      line,
      name,
      email,
      subjectIds: [...new Set(wanted.map((item) => subjects.get(slug(item)) as string))],
    });
  }
  return { parsed, errors };
}
