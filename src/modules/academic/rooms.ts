/* Avisos de sala: mesma sala no mesmo turno e ano, ou turma maior que a sala. */
import type { Shift } from "./schemas";

export type RoomUse = {
  className: string;
  year: number;
  shift: Shift;
  classCapacity: number;
};

/* Integral ocupa a sala de manhã e de tarde. */
const PERIODS: Record<Shift, string[]> = {
  MORNING: ["MORNING"],
  AFTERNOON: ["AFTERNOON"],
  EVENING: ["EVENING"],
  FULL_TIME: ["MORNING", "AFTERNOON"],
};

export function findRoomProblems(roomCapacity: number, uses: RoomUse[]): string[] {
  const problems: string[] = [];
  uses.forEach((use, index) => {
    if (use.classCapacity > roomCapacity) {
      problems.push(
        `${use.className} (${use.year}) tem ${use.classCapacity} vagas e a sala comporta ${roomCapacity}.`,
      );
    }
    for (const other of uses.slice(index + 1)) {
      const clash = PERIODS[use.shift].some((period) => PERIODS[other.shift].includes(period));
      if (clash && use.year === other.year) {
        problems.push(
          `${use.className} e ${other.className} (${use.year}) usam a sala no mesmo turno.`,
        );
      }
    }
  });
  return problems;
}
