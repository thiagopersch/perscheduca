import { describe, expect, it } from "vitest";
import { lateLessons } from "./diary";

/* 01/02/2027 é uma segunda-feira. */
const schoolDays = ["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05"];
const slot = { classGroupId: "a", subjectId: "mat", weekday: 1 };
const base = { slots: [slot, slot], schoolDays, lessons: [], dailyClasses: new Set<string>() };

describe("diário atrasado", () => {
  it("só conta 3 dias letivos depois, uma vez por disciplina e dia", () => {
    expect(lateLessons({ ...base, today: "2027-02-03" })).toEqual([]);
    expect(lateLessons({ ...base, today: "2027-02-04" })).toEqual([
      { classGroupId: "a", subjectId: "mat", date: "2027-02-01" },
    ]);
  });

  it("exige conteúdo, não só a chamada", () => {
    const lesson = { classGroupId: "a", subjectId: "mat", date: "2027-02-01" };
    const run = (content: string | null) =>
      lateLessons({ ...base, today: "2027-02-05", lessons: [{ ...lesson, content }] }).length;
    expect(run(null)).toBe(1);
    expect(run("Frações")).toBe(0);
  });

  it("na chamada por dia, o diário é da turma", () => {
    const late = lateLessons({ ...base, today: "2027-02-05", dailyClasses: new Set(["a"]) });
    expect(late).toEqual([{ classGroupId: "a", subjectId: null, date: "2027-02-01" }]);
  });
});
