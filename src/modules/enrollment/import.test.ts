import { readFileSync } from "node:fs";
import writeXlsxFile from "write-excel-file/node";
import { beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "@/lib/authorization";
import { createActor, createSchoolRecord } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import { importStudents, listStudents } from "./service";

const HEADER = "nome;data_nascimento;cpf;codigo;responsavel_nome;parentesco;responsavel_cpf";
const csv = (...lines: string[]) => ({
  name: "alunos.csv",
  content: Buffer.from([HEADER, ...lines].join("\n")),
});

let secretary: Actor;
let outsider: Actor;
let schoolId: string;

beforeAll(async () => {
  const tenant = await createTenant();
  schoolId = (await createSchoolRecord(tenant.id)).id;
  const other = (await createSchoolRecord(tenant.id)).id;
  secretary = await createActor(tenant.id, "SECRETARY", [schoolId]);
  outsider = await createActor(tenant.id, "SECRETARY", [other]);
});

const count = () => admin.student.count({ where: { tenantId: secretary.tenantId } });

describe("importação de alunos", () => {
  it("importa a planilha de 500 alunos só depois da confirmação", async () => {
    const file = { name: "alunos.csv", content: readFileSync("exemplos/alunos-500.csv") };

    const preview = await importStudents(secretary, schoolId, file, { confirm: false });
    expect(preview).toMatchObject({ total: 500, errorCount: 0, imported: false });
    expect(preview.sample).toHaveLength(10);
    expect(await count()).toBe(0);

    const done = await importStudents(secretary, schoolId, file, { confirm: true });
    expect(done.imported).toBe(true);
    expect((await listStudents(secretary)).total).toBe(500);
    expect(await admin.studentGuardian.count({ where: { tenantId: secretary.tenantId } })).toBe(
      500,
    );

    const again = await importStudents(secretary, schoolId, file, { confirm: true });
    expect(again.imported).toBe(false);
    expect(again.errors[0]).toMatchObject({ line: 2 });
    expect(await count()).toBe(500);
  }, 60_000);

  it("aponta os erros por linha e não grava nada", async () => {
    const before = await count();
    const report = await importStudents(
      secretary,
      schoolId,
      csv(
        "Aluno Válido;01/02/2015;;V1;;;",
        "Aluno Sem Data;;;;;;",
        "Aluno CPF;01/02/2015;123;;;;",
        "Aluno Data;31/02/2015;;;;;",
        "Aluno Parente;01/02/2015;;;Alguém;tio;",
        "Aluno Repetido;01/02/2015;;V1;;;",
      ),
      { confirm: true },
    );

    expect(report.imported).toBe(false);
    expect(report.errors.map((error) => error.line)).toEqual([3, 4, 5, 6, 7]);
    expect(report.errors.at(-1)?.message).toBe("Código repetido da linha 2.");
    expect(await count()).toBe(before);
  });

  it("lê XLSX com data e CPF numérico, e reaproveita o responsável", async () => {
    const text = (value: string) => ({ value, type: String });
    const row = (name: string) => [
      text(name),
      { value: new Date("2014-05-20T00:00:00Z"), type: Date, format: "dd/mm/yyyy" },
      text("Responsável Comum"),
      text("Mãe"),
      { value: 1234567890, type: Number },
    ];
    const content = await writeXlsxFile([
      ["Nome", "Data Nascimento", "Responsavel Nome", "Parentesco", "Responsavel CPF"].map(text),
      row("Irmã Planilha"),
      row("Irmão Planilha"),
    ]).toBuffer();

    const report = await importStudents(
      secretary,
      schoolId,
      { name: "alunos.xlsx", content },
      { confirm: true },
    );

    expect(report.errors).toEqual([]);
    expect(
      await admin.guardian.count({ where: { tenantId: secretary.tenantId, cpf: "01234567890" } }),
    ).toBe(1);
  });

  it("lê CSV salvo pelo Excel em Windows-1252", async () => {
    const content = Buffer.from(`${HEADER}\nJoão Acentuação;01/02/2015;;;;;`, "latin1");
    const report = await importStudents(
      secretary,
      schoolId,
      { name: "alunos.csv", content },
      { confirm: false },
    );

    expect(report.sample[0]?.name).toBe("João Acentuação");
  });

  it("recusa arquivo fora do modelo", async () => {
    await expect(
      importStudents(
        secretary,
        schoolId,
        { name: "a.csv", content: Buffer.from("aluno;x\n1;2") },
        { confirm: false },
      ),
    ).rejects.toMatchObject({ code: "invalid_file" });
  });

  it("não importa em escola sem acesso", async () => {
    await expect(
      importStudents(outsider, schoolId, csv("Aluno;01/02/2015;;;;;"), { confirm: true }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
