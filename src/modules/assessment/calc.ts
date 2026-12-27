import { Prisma } from "@/generated/prisma/client";

/* Contas de média, frequência e situação final. Funções puras, sempre em Decimal. */
type Decimal = Prisma.Decimal;
const Decimal = Prisma.Decimal;

export type FinalStatus =
  "IN_PROGRESS" | "PENDING_EXAM" | "APPROVED" | "FAILED_GRADE" | "FAILED_ATTENDANCE";

export const STATUS_LABELS: Record<FinalStatus, string> = {
  IN_PROGRESS: "Em andamento",
  PENDING_EXAM: "Em exame final",
  APPROVED: "Aprovado",
  FAILED_GRADE: "Reprovado por nota",
  FAILED_ATTENDANCE: "Reprovado por frequência",
};

/* Uma casa decimal, arredondando 0,05 para cima. */
export const roundGrade = (value: Decimal) => value.toDecimalPlaces(1, Decimal.ROUND_HALF_UP);

/* Média ponderada do período. A recuperação substitui se for maior. */
export function termAverage(
  scores: { value: Decimal; weight: Decimal }[],
  recovery?: Decimal | null,
): Decimal | null {
  const weights = scores.reduce((sum, score) => sum.plus(score.weight), new Decimal(0));
  if (weights.isZero()) return null;
  const total = scores.reduce(
    (sum, score) => sum.plus(score.value.times(score.weight)),
    new Decimal(0),
  );
  const average = roundGrade(total.dividedBy(weights));
  return recovery && recovery.greaterThan(average) ? roundGrade(recovery) : average;
}

/* Sem nenhuma chamada ainda não há percentual. Trunca: 74,96% não vira 75%. */
export function attendancePercent(present: number, total: number): Decimal | null {
  if (total === 0) return null;
  return new Decimal(present).times(100).dividedBy(total).toDecimalPlaces(1, Decimal.ROUND_DOWN);
}

export function finalResult(input: {
  /* Uma posição por período do ano; null se o período não foi fechado. */
  terms: (Decimal | null)[];
  exam: Decimal | null;
  attendance: Decimal | null;
  passingAverage: Decimal;
  examPassingAverage: Decimal;
  minimumAttendance: number;
}): { annual: Decimal | null; final: Decimal | null; status: FinalStatus } {
  const closed = input.terms.filter((value): value is Decimal => value !== null);
  if (closed.length === 0 || closed.length < input.terms.length) {
    return { annual: null, final: null, status: "IN_PROGRESS" };
  }
  const annual = roundGrade(
    closed.reduce((sum, value) => sum.plus(value), new Decimal(0)).dividedBy(closed.length),
  );
  if (input.attendance?.lessThan(input.minimumAttendance)) {
    return { annual, final: annual, status: "FAILED_ATTENDANCE" };
  }
  if (annual.greaterThanOrEqualTo(input.passingAverage)) {
    return { annual, final: annual, status: "APPROVED" };
  }
  if (!input.exam) return { annual, final: null, status: "PENDING_EXAM" };
  const final = roundGrade(annual.plus(input.exam).dividedBy(2));
  const passed = final.greaterThanOrEqualTo(input.examPassingAverage);
  return { annual, final, status: passed ? "APPROVED" : "FAILED_GRADE" };
}
