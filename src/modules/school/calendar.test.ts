import { describe, expect, it } from "vitest";
import { countSchoolDays, findTermProblem } from "./calendar";

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const term = (startsOn: string, endsOn: string) => ({
  startsOn: day(startsOn),
  endsOn: day(endsOn),
});

/* 05/01/2026 é uma segunda-feira. */
const week = [term("2026-01-05", "2026-01-11")];

describe("dias letivos", () => {
  it("conta de segunda a sexta", () => {
    expect(countSchoolDays(week, [])).toBe(5);
  });

  it("tira feriado e recesso e soma o sábado letivo", () => {
    expect(
      countSchoolDays(week, [
        { date: day("2026-01-06"), kind: "HOLIDAY" },
        { date: day("2026-01-07"), kind: "RECESS" },
        { date: day("2026-01-10"), kind: "EXTRA_SCHOOL_DAY" },
      ]),
    ).toBe(4);
  });

  it("não desconta feriado fora dos períodos", () => {
    expect(countSchoolDays(week, [{ date: day("2026-02-17"), kind: "HOLIDAY" }])).toBe(5);
  });
});

describe("períodos do ano letivo", () => {
  it("aceita períodos em sequência", () => {
    const terms = [term("2026-02-02", "2026-04-30"), term("2026-05-04", "2026-07-10")];
    expect(findTermProblem(terms, 2026)).toBeNull();
  });

  it.each([
    [[term("2025-12-01", "2026-03-01")], "dentro de 2026"],
    [[term("2026-03-01", "2026-02-01")], "antes do início"],
    [[term("2026-02-02", "2026-04-30"), term("2026-04-30", "2026-07-10")], "antes de o anterior"],
  ])("aponta o problema", (terms, message) => {
    expect(findTermProblem(terms, 2026)).toContain(message);
  });
});
