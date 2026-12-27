import { Prisma } from "@/generated/prisma/client";

/* Contas de dinheiro. Funções puras, sempre em Decimal. */
type Decimal = Prisma.Decimal;
const Decimal = Prisma.Decimal;

export const roundMoney = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export const discounted = (amount: Decimal, discountPercent: Decimal) =>
  roundMoney(amount.times(new Decimal(100).minus(discountPercent)).dividedBy(100));

const DAY = 24 * 60 * 60 * 1000;

/* Vencimento em sábado ou domingo pode ser pago na segunda sem encargos. */
export function effectiveDue(dueDate: Date) {
  const weekday = dueDate.getUTCDay();
  const shift = weekday === 6 ? 2 : weekday === 0 ? 1 : 0;
  return new Date(dueDate.getTime() + shift * DAY);
}

/* Multa única mais juros ao mês, proporcionais aos dias corridos desde o vencimento. */
export function amountDue(
  invoice: {
    amount: Decimal;
    dueDate: Date;
    finePercent: Decimal;
    interestPercent: Decimal;
  },
  on: Date,
): Decimal {
  if (on <= effectiveDue(invoice.dueDate)) return invoice.amount;
  const days = Math.round((on.getTime() - invoice.dueDate.getTime()) / DAY);
  const fine = invoice.amount.times(invoice.finePercent).dividedBy(100);
  const interest = invoice.amount
    .times(invoice.interestPercent)
    .dividedBy(100)
    .times(days)
    .dividedBy(30);
  return roundMoney(invoice.amount.plus(fine).plus(interest));
}
