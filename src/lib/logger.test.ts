import { describe, expect, it } from "vitest";
import { describeError, sanitize } from "@/lib/logger";

describe("logs sem dados pessoais", () => {
  it("oculta tudo que não for identificador ou código", () => {
    expect(
      sanitize({ userId: "u1", name: "Maria", email: "m@x.com", grade: 7, entity: { cpf: "1" } }),
    ).toEqual({
      userId: "u1",
      name: "[oculto]",
      email: "[oculto]",
      grade: "[oculto]",
      entity: "[oculto]",
    });
  });

  it("não registra a mensagem do erro", () => {
    const error = Object.assign(new Error("duplicate key maria@x.com"), { code: "P2002" });

    expect(describeError(error)).toEqual({ errorName: "Error", code: "P2002" });
  });
});
