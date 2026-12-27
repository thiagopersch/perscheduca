/* Data de hoje (aaaa-mm-dd) no fuso das escolas. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
