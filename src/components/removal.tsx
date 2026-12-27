import { ActionButton } from "@/components/action-button";
import { ConfirmButton } from "@/components/confirm-button";
import { ItemList } from "@/components/item-list";
import type { ActionResult } from "@/lib/action-result";

/* Excluir: sem uso, apaga; com histórico, inativa. */
export function RemoveButton({
  action,
  name,
}: {
  action: () => Promise<ActionResult>;
  name: string;
}) {
  return (
    <ConfirmButton
      action={action}
      label="Excluir"
      title={`Excluir ${name}?`}
      description="Sem histórico, o cadastro é apagado. Com histórico, fica inativo: sai das listas e os registros continuam."
    />
  );
}

export function InactiveList({
  items,
}: {
  items: { id: string; title: string; restore: () => Promise<ActionResult> }[];
}) {
  if (items.length === 0) return null;
  return (
    <details className="grid gap-2">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        Inativos ({items.length})
      </summary>
      <ItemList
        items={items.map((item) => ({
          id: item.id,
          title: item.title,
          action: <ActionButton action={item.restore} label="Reativar" />,
        }))}
        empty={["Nada inativo", ""]}
      />
    </details>
  );
}
