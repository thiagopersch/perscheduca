/*
 * CSV com ponto e vírgula, para abrir em planilha no Brasil. Texto que começa
 * como fórmula ganha um apóstrofo, para a planilha não executar.
 */
export function toCsv(rows: string[][]): string {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  /* O BOM faz a planilha reconhecer os acentos. */
  return `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}
