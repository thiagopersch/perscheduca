import type { Metadata } from "next";
import Link from "next/link";
import { confirmRead, requestReenrollment } from "@/app/actions/family";
import { ActionButton } from "@/components/action-button";
import { PushButton } from "@/components/push-button";
import { EmptyState } from "@/components/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireActor } from "@/lib/session";
import { listMyAnnouncements, listMyStudents } from "@/modules/family/service";
import { getPushPublicKey } from "@/modules/settings/service";

export const metadata: Metadata = { title: "Hoje" };

const stamp = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
});

const REQUEST_LABELS = {
  PENDING: "Rematrícula pedida, aguardando a secretaria.",
  APPROVED: "Rematrícula aprovada.",
  REJECTED: "Pedido recusado. Fale com a secretaria.",
};

export default async function Page() {
  const actor = await requireActor(["FAMILY"]);
  const students = await listMyStudents(actor);
  const announcements = await listMyAnnouncements(actor);
  const publicKey = await getPushPublicKey(actor.tenantId);

  return (
    <>
      <h1 className="text-xl font-semibold">Hoje</h1>
      {students.length === 0 && (
        <EmptyState
          title="Nenhum aluno vinculado"
          description="Peça à secretaria para cadastrar o seu e-mail no aluno."
        />
      )}
      {students.map((student) => (
        <Card key={student.id}>
          <CardHeader>
            <CardTitle>{student.name}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {student.className ?? "Sem matrícula ativa"}
            </p>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <Link
              className="inline-flex min-h-11 items-center underline"
              href={`/familia/alunos/${student.id}`}
            >
              Boletim e recados
            </Link>
            {student.reenrollment?.status && <p>{REQUEST_LABELS[student.reenrollment.status]}</p>}
            {student.reenrollment &&
              (!student.reenrollment.status || student.reenrollment.status === "REJECTED") && (
                <ActionButton
                  action={requestReenrollment.bind(null, student.id)}
                  label={`Pedir rematrícula para ${student.reenrollment.year}`}
                />
              )}
          </CardContent>
        </Card>
      ))}
      <h2 className="font-semibold">Comunicados</h2>
      {announcements.length === 0 && (
        <EmptyState title="Nenhum comunicado" description="Os avisos da escola aparecem aqui." />
      )}
      {announcements.map((item) => (
        <Card key={item.id}>
          <CardHeader>
            <CardTitle>{item.title}</CardTitle>
            <p className="text-sm text-muted-foreground">{stamp.format(item.createdAt)}</p>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p className="whitespace-pre-line">{item.body}</p>
            {item.read ? (
              <p className="text-muted-foreground">Leitura confirmada.</p>
            ) : (
              <ActionButton action={confirmRead.bind(null, item.id)} label="Confirmar leitura" />
            )}
          </CardContent>
        </Card>
      ))}
      {publicKey && <PushButton publicKey={publicKey} />}
    </>
  );
}
