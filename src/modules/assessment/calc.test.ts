import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { attendancePercent, finalResult, termAverage } from "./calc";

const d = (value: number | string) => new Prisma.Decimal(value);
const score = (value: number | string, weight = 1) => ({ value: d(value), weight: d(weight) });

describe("média do período", () => {
  it("pondera pelo peso", () => {
    expect(termAverage([score(10, 3), score(2, 1)])?.toString()).toBe("8");
  });

  it("arredonda 0,05 para cima sem erro de ponto flutuante", () => {
    expect(termAverage([score("5.95")])?.toString()).toBe("6");
    expect(termAverage([score("5.94")])?.toString()).toBe("5.9");
  });

  it("usa a recuperação só se for maior", () => {
    expect(termAverage([score(4)], d(7))?.toString()).toBe("7");
    expect(termAverage([score(8)], d(7))?.toString()).toBe("8");
  });

  it("não inventa média sem nota", () => {
    expect(termAverage([], d(7))).toBeNull();
  });
});

describe("frequência", () => {
  it("trunca em uma casa", () => {
    expect(attendancePercent(2249, 3000)?.toString()).toBe("74.9");
    expect(attendancePercent(0, 0)).toBeNull();
  });
});

describe("situação final", () => {
  const rules = { passingAverage: d(6), examPassingAverage: d(5), minimumAttendance: 75 };
  const result = (terms: (number | null)[], attendance: number, exam: number | null = null) =>
    finalResult({
      ...rules,
      terms: terms.map((value) => (value === null ? null : d(value))),
      attendance: d(attendance),
      exam: exam === null ? null : d(exam),
    }).status;

  it("fica em andamento enquanto faltar período", () => {
    expect(result([10, 10, 10, null], 100)).toBe("IN_PROGRESS");
  });

  it("aprova na média exata e na frequência exata", () => {
    expect(result([6, 6, 6, 6], 75)).toBe("APPROVED");
  });

  it("reprova por frequência mesmo com nota", () => {
    expect(result([10, 10, 10, 10], 74.9)).toBe("FAILED_ATTENDANCE");
  });

  it("manda para exame e decide pela metade da soma", () => {
    expect(result([5, 5, 5, 5], 90)).toBe("PENDING_EXAM");
    expect(result([5, 5, 5, 5], 90, 5)).toBe("APPROVED");
    expect(result([5, 5, 5, 5], 90, 4.8)).toBe("FAILED_GRADE");
  });
});
