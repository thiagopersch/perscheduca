/* Contagem de dias letivos (seção 6 do plano). Datas em UTC. */
export const MIN_SCHOOL_DAYS = 200;

export const TERM_COUNT = { BIMESTER: 4, TRIMESTER: 3 } as const;

type Range = { startsOn: Date; endsOn: Date };
type Exception = { date: Date; kind: "HOLIDAY" | "RECESS" | "EXTRA_SCHOOL_DAY" };

const DAY = 24 * 60 * 60 * 1000;
const key = (date: Date) => date.toISOString().slice(0, 10);

/*
 * Letivo é todo dia de segunda a sexta dentro de um período, menos feriados e
 * recessos, mais os dias letivos extras (um sábado, por exemplo).
 */
export function countSchoolDays(terms: Range[], exceptions: Exception[]): number {
  return schoolDays(terms, exceptions).size;
}

function schoolDays(terms: Range[], exceptions: Exception[]): Set<string> {
  const days = new Set<string>();
  for (const { startsOn, endsOn } of terms) {
    for (let time = startsOn.getTime(); time <= endsOn.getTime(); time += DAY) {
      const date = new Date(time);
      const weekday = date.getUTCDay();
      if (weekday !== 0 && weekday !== 6) days.add(key(date));
    }
  }
  for (const { date, kind } of exceptions) {
    if (kind === "EXTRA_SCHOOL_DAY") days.add(key(date));
    else days.delete(key(date));
  }
  return days;
}

/* Devolve o problema encontrado nos períodos, ou null. */
export function findTermProblem(terms: Range[], year: number): string | null {
  for (const [index, term] of terms.entries()) {
    const label = `${index + 1}º período`;
    if (term.startsOn.getUTCFullYear() !== year || term.endsOn.getUTCFullYear() !== year) {
      return `O ${label} precisa estar dentro de ${year}.`;
    }
    if (term.endsOn < term.startsOn) return `No ${label}, o fim vem antes do início.`;
    const previous = terms[index - 1];
    if (previous && term.startsOn <= previous.endsOn) {
      return `O ${label} começa antes de o anterior terminar.`;
    }
  }
  return null;
}

/* Os dias letivos, em ordem, como aaaa-mm-dd. */
export function listSchoolDays(terms: Range[], exceptions: Exception[]): string[] {
  return [...schoolDays(terms, exceptions)].sort();
}
