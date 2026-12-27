import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Provedor de pagamento SIMULADO: nenhum código gerado aqui pode ser pago.
 * O provedor real entra implementando esta mesma interface.
 */
export type Charge = { chargeId: string; pixCode: string; boletoLine: string };

export interface PaymentProvider {
  createCharge(invoiceId: string): Promise<Charge>;
}

export const simulatedCharge = (chargeId: string): Charge => ({
  chargeId,
  pixCode: `SIMULADO-PIX-${chargeId}`,
  boletoLine: `SIMULADO-BOLETO-${chargeId}`,
});

export const paymentProvider: PaymentProvider = {
  createCharge: async (invoiceId) => simulatedCharge(`sim_${invoiceId}`),
};

export const sign = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest("hex");

export function hasValidSignature(body: string, signature: string, secret: string) {
  const expected = Buffer.from(sign(body, secret), "hex");
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
