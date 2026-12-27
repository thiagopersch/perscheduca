import type { Metadata } from "next";
import { createFeePlan } from "@/app/actions/finance";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { today } from "@/lib/dates";
import { requireActor } from "@/lib/session";
import { getReconciliation, listFeePlans, listOverdue } from "@/modules/finance/service";

export const metadata: Metadata = { title: "Financeiro" };

const money = (value: string) => `R$ ${value.replace(".", ",")}`;

export default async function Page({ searchParams }: PageProps<"/gestao/financeiro">) {
  const actor = await requireActor(["NETWORK_ADMIN", "SCHOOL_MANAGEMENT"]);
  const requested = String((await searchParams).mes ?? "");
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : today().slice(0, 7);
  const { schools, plans } = await listFeePlans(actor);
  const overdue = await listOverdue(actor);
  const report = await getReconciliation(actor, month);
  const divergent = report.payments.filter((item) => item.divergent).length;

  return (
    <>
      <h1 className="text-xl font-semibold">Financeiro</h1>
      <Alert>
        <AlertDescription>
          Provedor de pagamento simulado: os códigos de Pix e boleto não podem ser pagos.
        </AlertDescription>
      </Alert>

      <h2 className="font-semibold">Conciliação do mês</h2>
      <form className="flex items-end gap-2">
        <label className="grid gap-1 text-sm font-medium">
          Mês
          <input
            type="month"
            name="mes"
            defaultValue={month}
            className="h-11 rounded-md border bg-background px-3 text-base"
          />
        </label>
        <button type="submit" className="h-11 rounded-md border px-4 text-sm">
          Ver
        </button>
      </form>
      <p>
        Vencimentos no mês: {money(report.billed)} · Recebido no mês: {money(report.received)}
      </p>
      {divergent > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            {divergent} pagamento(s) sem baixa (valor a menor ou mensalidade cancelada).
          </AlertDescription>
        </Alert>
      )}
      <a
        className="inline-flex min-h-11 items-center underline"
        href={`/api/finance/reconciliation?mes=${month}`}
      >
        Baixar pagamentos (CSV)
      </a>

      <h2 className="font-semibold">Inadimplência</h2>
      <ItemList
        items={overdue.map((item) => ({
          id: item.id,
          title: item.name,
          detail: `${item.count} mensalidade(s) · ${money(item.total)} com encargos`,
          href: `/alunos/${item.id}`,
        }))}
        empty={["Ninguém em atraso", "Mensalidades vencidas aparecem aqui."]}
      />

      <h2 className="font-semibold">Planos</h2>
      <ItemList
        items={plans.map((plan) => ({
          id: plan.id,
          title: plan.name,
          detail: `${plan.school.name} · ${plan.installments}x de ${money(plan.amount.toFixed(2))}, vence dia ${plan.dueDay}`,
        }))}
        empty={["Nenhum plano", "Crie um plano para poder fazer contratos."]}
      />
      <RecordForm
        title="Novo plano"
        submitLabel="Criar plano"
        action={createFeePlan}
        resetOnSuccess
        defaultValues={{
          installments: "12",
          dueDay: "10",
          finePercent: "2",
          interestPercent: "1",
        }}
        fields={[
          {
            name: "schoolId",
            label: "Escola",
            type: "select",
            options: schools.map((school) => ({ value: school.id, label: school.name })),
          },
          { name: "name", label: "Nome do plano" },
          { name: "amount", label: "Valor da mensalidade (R$)" },
          { name: "installments", label: "Quantidade de mensalidades", type: "number" },
          { name: "dueDay", label: "Dia do vencimento (1 a 28)", type: "number" },
          { name: "finePercent", label: "Multa por atraso (%)" },
          { name: "interestPercent", label: "Juros ao mês (%)" },
        ]}
      />
    </>
  );
}
