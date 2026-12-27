/* Data (aaaa-mm-dd) no fuso das escolas: a de hoje ou a do instante informado. */
export function today(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(at);
}
