import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "..");

const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => /\.tsx?$/.test(file) && !file.startsWith("generated/"))
  .filter((file) => !file.endsWith(".test.ts"));

function importing(module: string) {
  const pattern = new RegExp(`from ["']${module}["']`);
  return files.filter((file) => pattern.test(readFileSync(path.join(SRC, file), "utf8")));
}

describe("regras de arquitetura", () => {
  /* Dados de escola só por withTenant(); o cliente direto é de src/lib e identity. */
  it("o cliente do banco sem rede não é usado fora de src/lib e identity", () => {
    const offenders = importing("@/lib/db").filter(
      (file) => !file.startsWith("lib/") && !file.startsWith("modules/identity/"),
    );

    expect(offenders).toEqual([]);
  });

  it("um módulo só acessa outro pelo service", () => {
    const offenders = files.filter((file) => {
      const source = readFileSync(path.join(SRC, file), "utf8");
      return /from ["']@\/modules\/[\w-]+\/repository["']/.test(source);
    });

    expect(offenders).toEqual([]);
  });
});
