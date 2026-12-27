import { describe, expect, it } from "vitest";
import { findRoomProblems, type RoomUse } from "./rooms";

const use = (className: string, shift: RoomUse["shift"], year = 2026): RoomUse => ({
  className,
  shift,
  year,
  classCapacity: 30,
});

describe("avisos de sala", () => {
  it("não avisa em turnos ou anos diferentes", () => {
    const uses = [use("A", "MORNING"), use("B", "AFTERNOON"), use("C", "MORNING", 2027)];
    expect(findRoomProblems(30, uses)).toEqual([]);
  });

  it("avisa no mesmo turno, e o integral choca com manhã e tarde", () => {
    expect(findRoomProblems(30, [use("A", "MORNING"), use("B", "MORNING")])).toHaveLength(1);
    const uses = [use("A", "FULL_TIME"), use("B", "MORNING"), use("C", "AFTERNOON")];
    expect(findRoomProblems(30, uses)).toHaveLength(2);
    expect(findRoomProblems(30, [use("A", "FULL_TIME"), use("B", "EVENING")])).toEqual([]);
  });

  it("avisa quando a turma passa da lotação", () => {
    expect(findRoomProblems(29, [use("A", "MORNING")])).toHaveLength(1);
  });
});
