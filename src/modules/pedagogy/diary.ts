/* Diário atrasado: aula da grade sem chamada ou conteúdo 3 dias letivos depois. */
export const DIARY_TOLERANCE_DAYS = 3;

export type Slot = { classGroupId: string; subjectId: string; weekday: number };

export type Recorded = {
  classGroupId: string;
  subjectId: string | null;
  date: string;
  content: string | null;
};

export type LateLesson = { classGroupId: string; subjectId: string | null; date: string };

export function lateLessons(input: {
  slots: Slot[];
  /* Dias letivos em ordem, como aaaa-mm-dd. */
  schoolDays: string[];
  lessons: Recorded[];
  today: string;
  /* Turmas com chamada por dia: o diário é um por turma. */
  dailyClasses: Set<string>;
}): LateLesson[] {
  const past = input.schoolDays.filter((day) => day <= input.today);
  const due = past.slice(0, Math.max(0, past.length - DIARY_TOLERANCE_DAYS));
  const done = new Set(
    input.lessons
      .filter((lesson) => lesson.content?.trim())
      .map((lesson) => `${lesson.classGroupId}:${lesson.subjectId ?? ""}:${lesson.date}`),
  );
  const late = new Map<string, LateLesson>();
  for (const date of due) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    for (const slot of input.slots) {
      if (slot.weekday !== weekday) continue;
      const subjectId = input.dailyClasses.has(slot.classGroupId) ? null : slot.subjectId;
      const key = `${slot.classGroupId}:${subjectId ?? ""}:${date}`;
      if (!done.has(key)) late.set(key, { classGroupId: slot.classGroupId, subjectId, date });
    }
  }
  return [...late.values()];
}
