import "server-only";
import { z } from "zod";
import { recordAction } from "@/lib/audit";
import { authorize, schoolScope, type Actor } from "@/lib/authorization";
import { withTenant } from "@/lib/tenant";
import { attendancePercent } from "@/modules/assessment/calc";
import { countAttendance } from "@/modules/attendance/service";

const yearSchema = z.coerce.number().int().min(2000).max(2100);
const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Informe o mês no formato AAAA-MM.");

/* Vagas e transferências por escola e turma, no ano. */
export async function getVacancies(actor: Actor, year: unknown) {
  authorize(actor, "enrollment.manage");
  const selected = yearSchema.parse(year);
  return withTenant(actor.tenantId, async (tx) => {
    const schools = await tx.school.findMany({
      where: { id: schoolScope(actor), archivedAt: null },
      orderBy: { name: "asc" },
    });
    const groups = await tx.classGroup.findMany({
      where: { academicYear: { schoolId: schoolScope(actor), year: selected }, archivedAt: null },
      include: {
        academicYear: true,
        gradeLevel: true,
        enrollments: { select: { status: true } },
      },
      orderBy: [{ gradeLevel: { position: "asc" } }, { name: "asc" }],
    });
    return schools.map((school) => {
      const classes = groups
        .filter((group) => group.academicYear.schoolId === school.id)
        .map((group) => {
          const count = (status: "ACTIVE" | "TRANSFERRED") =>
            group.enrollments.filter((item) => item.status === status).length;
          const enrolled = count("ACTIVE");
          return {
            id: group.id,
            name: `${group.gradeLevel.name} · ${group.name}`,
            capacity: group.capacity,
            enrolled,
            free: Math.max(0, group.capacity - enrolled),
            transferred: count("TRANSFERRED"),
          };
        });
      const total = (key: "capacity" | "enrolled" | "free" | "transferred") =>
        classes.reduce((sum, item) => sum + item[key], 0);
      return {
        id: school.id,
        name: school.name,
        classes,
        capacity: total("capacity"),
        enrolled: total("enrolled"),
        free: total("free"),
        transferred: total("transferred"),
      };
    });
  });
}

/* Condicionalidade de frequência (Lei 14.601/2023): 4 e 5 anos, 60%; 6 a 18, 75%. */
export function minimumFor(age: number): number | null {
  if (age === 4 || age === 5) return 60;
  return age >= 6 && age <= 18 ? 75 : null;
}

function ageOn(birth: Date, on: Date) {
  const years = on.getUTCFullYear() - birth.getUTCFullYear();
  const before =
    on.getUTCMonth() < birth.getUTCMonth() ||
    (on.getUTCMonth() === birth.getUTCMonth() && on.getUTCDate() < birth.getUTCDate());
  return before ? years - 1 : years;
}

/* Frequência do mês dos alunos com NIS e matrícula ativa. */
export async function getAttendanceReport(actor: Actor, month: unknown) {
  authorize(actor, "enrollment.manage");
  const value = monthSchema.parse(month);
  const [year = 0, number = 0] = value.split("-").map(Number);
  const from = new Date(Date.UTC(year, number - 1, 1));
  const to = new Date(Date.UTC(year, number, 0));
  return withTenant(actor.tenantId, async (tx) => {
    const enrollments = await tx.enrollment.findMany({
      where: {
        year,
        status: "ACTIVE",
        student: { nis: { not: null }, schoolId: schoolScope(actor) },
      },
      include: {
        student: true,
        classGroup: { include: { academicYear: { include: { school: true } } } },
      },
      orderBy: { student: { name: "asc" } },
    });
    const totals = await countAttendance(
      tx,
      enrollments.map((item) => item.id),
      { from, to },
    );
    await recordAction(tx, actor, "report.attendance_read", "Tenant", actor.tenantId);
    const rows = enrollments.flatMap(({ id, student, classGroup }) => {
      const minimum = minimumFor(ageOn(student.birthDate, to));
      if (minimum === null) return [];
      const total = totals.get(id);
      const percent = total ? attendancePercent(total.present, total.total) : null;
      return [
        {
          id: student.id,
          name: student.name,
          nis: student.nis!,
          school: classGroup.academicYear.school.name,
          className: classGroup.name,
          percent: percent?.toFixed(1) ?? null,
          minimum,
          below: percent ? percent.lessThan(minimum) : false,
        },
      ];
    });
    return { month: value, rows };
  });
}
