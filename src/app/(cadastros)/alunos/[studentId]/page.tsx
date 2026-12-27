import type { Metadata } from "next";
import { addGuardian, removeGuardian, updateStudent } from "@/app/actions/registrations";
import { removeStudent, restoreStudent } from "@/app/actions/records";
import { ActionButton } from "@/components/action-button";
import { ConfirmButton } from "@/components/confirm-button";
import { RemoveButton } from "@/components/removal";
import { EnrollmentHistory } from "@/components/enrollment-history";
import { Occurrences } from "@/components/occurrences";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { StudentFinance } from "@/components/student-finance";
import { StudentPrivacy } from "@/components/student-privacy";
import { requireActor } from "@/lib/session";
import { RELATIONSHIPS } from "@/modules/enrollment/schemas";
import { getStudentRecord } from "@/modules/enrollment/service";
import { listClassGroups } from "@/modules/academic/service";
import { can } from "@/modules/identity/permissions";
import { listOccurrences } from "@/modules/pedagogy/service";
import { studentFields } from "../student-fields";

export const metadata: Metadata = { title: "Aluno" };

export default async function Page({ params }: PageProps<"/alunos/[studentId]">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  const { studentId } = await params;
  const record = await getStudentRecord(actor, studentId);
  const groups = await listClassGroups(actor);
  const history = <EnrollmentHistory enrollments={record.enrollments} groups={groups} />;
  const { student } = record;

  /* O aluno já saiu: fica só o que aconteceu nas escolas de quem consulta. */
  if (!student) {
    return (
      <>
        <h1 className="text-xl font-semibold">{record.name}</h1>
        <p className="text-sm text-muted-foreground">
          Este aluno não está mais nas suas escolas. Aparece só o histórico delas.
        </p>
        {history}
      </>
    );
  }

  const occurrences = can(actor.role, "occurrence.write")
    ? await listOccurrences(actor, studentId)
    : null;

  return (
    <>
      <h1 className="text-xl font-semibold">{student.name}</h1>
      <h2 className="font-semibold">Matrículas</h2>
      {record.enrollments.length > 0 && (
        <p>
          <a className="underline" href={`/api/documents/transcript/${studentId}`}>
            Histórico escolar (PDF)
          </a>
        </p>
      )}
      {history}
      {occurrences && (
        <>
          <h2 className="font-semibold">Ocorrências e acompanhamento</h2>
          <Occurrences studentId={student.id} items={occurrences.items} />
        </>
      )}
      {can(actor.role, "finance.manage") && <StudentFinance actor={actor} studentId={student.id} />}
      <h2 className="font-semibold">Responsáveis</h2>
      <ItemList
        items={student.guardians.map(({ guardian, relationship }) => ({
          id: guardian.id,
          title: guardian.name,
          detail: [RELATIONSHIPS[relationship], guardian.phone, guardian.email]
            .filter(Boolean)
            .join(" · "),
          action: (
            <ConfirmButton
              action={removeGuardian.bind(null, student.id, guardian.id)}
              label="Remover"
              title="Remover responsável?"
              description="A pessoa deixa de estar ligada a este aluno."
            />
          ),
        }))}
        empty={["Nenhum responsável", "Inclua pelo menos um responsável."]}
      />
      <RecordForm
        title="Incluir responsável"
        submitLabel="Incluir responsável"
        action={addGuardian.bind(null, student.id)}
        resetOnSuccess
        fields={[
          { name: "name", label: "Nome completo" },
          {
            name: "relationship",
            label: "Parentesco",
            type: "select",
            options: Object.entries(RELATIONSHIPS).map(([value, label]) => ({ value, label })),
          },
          { name: "cpf", label: "CPF (opcional)" },
          { name: "phone", label: "Telefone (opcional)", type: "tel" },
          { name: "email", label: "E-mail (opcional)", type: "email" },
        ]}
      />
      <StudentPrivacy
        actor={actor}
        studentId={student.id}
        guardians={student.guardians.map(({ guardian }) => ({
          id: guardian.id,
          name: guardian.name,
        }))}
      />
      <RecordForm
        title="Dados do aluno"
        submitLabel="Salvar"
        action={updateStudent.bind(null, student.id)}
        fields={await studentFields(actor)}
        defaultValues={{
          schoolId: student.schoolId,
          name: student.name,
          birthDate: student.birthDate.toISOString().slice(0, 10),
          cpf: student.cpf ?? "",
          code: student.code ?? "",
          email: student.email ?? "",
          nis: student.nis ?? "",
        }}
      />
      {can(actor.role, "school.configure") &&
        (!student.archivedAt ? (
          <RemoveButton action={removeStudent.bind(null, student.id)} name="o aluno" />
        ) : (
          !student.anonymizedAt && (
            <ActionButton action={restoreStudent.bind(null, student.id)} label="Reativar aluno" />
          )
        ))}
    </>
  );
}
