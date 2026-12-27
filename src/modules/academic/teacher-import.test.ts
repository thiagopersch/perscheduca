import { describe, expect, it } from "vitest";
import { readTeacherRows, validateTeacherRows } from "./teacher-import";

const existing = {
  subjects: [{ id: "mat", name: "Matemática" }],
  teachers: [{ name: "Ana Souza", email: "ana@exemplo.test", inSchool: true }],
};

async function check(csv: string) {
  return validateTeacherRows(await readTeacherRows(Buffer.from(csv), "p.csv"), existing);
}

describe("importação de professores", () => {
  it("liga as disciplinas pelo nome, sem depender de acento", async () => {
    const { parsed, errors } = await check(
      "nome,email,disciplinas\nBruno Lima,bruno@exemplo.test,matematica; Matemática\n",
    );
    expect(errors).toEqual([]);
    expect(parsed[0]?.subjectIds).toEqual(["mat"]);
  });

  it("aponta disciplina desconhecida e repetidos, por linha", async () => {
    const { parsed, errors } = await check(
      [
        "nome,email,disciplinas",
        "Carla Dias,,Física",
        "Outra Pessoa,ANA@exemplo.test,",
        "Ana Souza,,",
        "Davi Reis,davi@exemplo.test,",
        "Davi Reis Filho,davi@exemplo.test,",
      ].join("\n"),
    );
    expect(errors.map((error) => error.line)).toEqual([2, 3, 4, 6]);
    expect(parsed.map((row) => row.line)).toEqual([5]);
  });
});
