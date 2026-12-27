/* Erro de regra de negócio: a mensagem pode ser mostrada a quem usa o sistema. */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
