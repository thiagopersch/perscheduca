import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { amountDue, discounted } from "./calc";

const money = (value: string) => new Prisma.Decimal(value);
const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe("encargos e descontos", () => {
  const invoice = {
    amount: money("500.00"),
    /* 10/03/2027 é uma quarta-feira. */
    dueDate: day("2027-03-10"),
    finePercent: money("2"),
    interestPercent: money("1"),
  };

  it("não cobra encargos até o vencimento", () => {
    expect(amountDue(invoice, day("2027-03-10")).toFixed(2)).toBe("500.00");
  });

  it("cobra multa de 2% e juros de 1% ao mês por dia de atraso", () => {
    /* 500 + 10 de multa + 500 × 1% × 15/30 = 512,50. */
    expect(amountDue(invoice, day("2027-03-25")).toFixed(2)).toBe("512.50");
  });

  it("aceita na segunda o que venceu no fim de semana", () => {
    const saturday = { ...invoice, dueDate: day("2027-03-13") };
    expect(amountDue(saturday, day("2027-03-15")).toFixed(2)).toBe("500.00");
    expect(amountDue(saturday, day("2027-03-16")).toFixed(2)).toBe("510.50");
  });

  it("aplica o desconto em centavos, arredondando para cima na metade", () => {
    expect(discounted(money("333.33"), money("50")).toFixed(2)).toBe("166.67");
  });
});
