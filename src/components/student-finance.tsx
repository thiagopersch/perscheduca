import { cancelContract, createContract } from "@/app/actions/finance";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import { RecordForm } from "@/components/record-form";
import type { Actor } from "@/lib/authorization";
import { today } from "@/lib/dates";
import { getStudentFinance } from "@/modules/finance/service";

const date = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const STATUS = { OPEN: "Em aberto", PAID: "Paga", CANCELLED: "Cancelada" };
const money = (value: string) => `R$ ${value.replace(".", ",")}`;

export async function StudentFinance({ actor, studentId }: { actor: Actor; studentId: string }) {
  const { plans, contracts, invoices } = await getStudentFinance(actor, studentId);

  return (
    <>
      <h2 className="font-semibold">Contratos e mensalidades</h2>
      <ItemList
        items={contracts.map((contract) => ({
          id: contract.id,
          title: `${contract.year} · ${contract.plan.name}`,
          detail: [
            contract.discountPercent.greaterThan(0)
              ? `Desconto de ${contract.discountPercent.toString()}% (${contract.discountReason})`
              : "Sem desconto",
            contract.cancelledAt ? "cancelado" : "ativo",
          ].join(" · "),
          action: !contract.cancelledAt && (
            <ConfirmButton
              action={cancelContract.bind(null, contract.id)}
              label="Cancelar"
              title="Cancelar o contrato?"
              description="As mensalidades a vencer são canceladas. As atrasadas continuam devidas."
            />
          ),
        }))}
        empty={["Nenhum contrato", "Crie um contrato para gerar as mensalidades."]}
      />
      {invoices.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              {date.format(invoice.dueDate)} · {money(invoice.amount)} · {STATUS[invoice.status]}
              {invoice.dueToday && invoice.dueToday !== invoice.amount
                ? ` · hoje: ${money(invoice.dueToday)}`
                : ""}
            </li>
          ))}
        </ul>
      )}
      <RecordForm
        title="Novo contrato"
        submitLabel="Criar contrato"
        action={createContract.bind(null, studentId)}
        defaultValues={{
          year: today().slice(0, 4),
          firstMonth: "2",
          discountPercent: "0",
        }}
        fields={[
          {
            name: "planId",
            label: "Plano",
            type: "select",
            options: plans.map((plan) => ({
              value: plan.id,
              label: `${plan.name} · ${plan.installments}x de ${money(plan.amount.toFixed(2))}`,
            })),
          },
          { name: "year", label: "Ano", type: "number" },
          { name: "firstMonth", label: "Mês da primeira mensalidade", type: "number" },
          { name: "discountPercent", label: "Desconto ou bolsa (%)" },
          { name: "discountReason", label: "Motivo do desconto" },
        ]}
      />
    </>
  );
}
