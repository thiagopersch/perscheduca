import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/states";
import { Card, CardContent } from "@/components/ui/card";

export type Item = {
  id: string;
  title: string;
  detail?: ReactNode;
  href?: string;
  action?: ReactNode;
  /* Conteúdo abaixo da linha, como um formulário de edição. */
  extra?: ReactNode;
};

export function ItemList({ items, empty }: { items: Item[]; empty: [string, string] }) {
  if (items.length === 0) return <EmptyState title={empty[0]} description={empty[1]} />;
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.id}>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                {item.href ? (
                  <Link href={item.href} className="inline-flex min-h-11 items-center underline">
                    {item.title}
                  </Link>
                ) : (
                  <p className="font-medium">{item.title}</p>
                )}
                {item.detail && <p className="text-sm text-muted-foreground">{item.detail}</p>}
              </div>
              {item.action}
              {item.extra && <div className="w-full">{item.extra}</div>}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
