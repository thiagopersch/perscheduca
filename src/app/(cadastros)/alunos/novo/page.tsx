import type { Metadata } from "next";
import { createStudent } from "@/app/actions/registrations";
import { RecordForm } from "@/components/record-form";
import { requireActor } from "@/lib/session";
import { studentFields } from "../student-fields";

export const metadata: Metadata = { title: "Novo aluno" };

export default async function Page() {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT", "SECRETARY"]);
  return (
    <>
      <h1 className="text-xl font-semibold">Novo aluno</h1>
      <RecordForm
        title="Dados do aluno"
        submitLabel="Cadastrar aluno"
        action={createStudent}
        fields={await studentFields(actor)}
      />
    </>
  );
}
