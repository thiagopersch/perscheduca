/*
 * O Prisma 7.10 busca relações em paralelo mesmo dentro de uma transação, que
 * usa uma única conexão. O `pg` enfileira essas consultas, mas avisa que isso
 * deixa de existir no `pg` 9. Aqui a fila é feita antes de chegar no `pg`.
 * Remover quando o adaptador do Prisma fizer isso sozinho.
 */
import { PrismaPg } from "@prisma/adapter-pg";

export function oneAtATime() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    /* Uma falha não trava a fila: a próxima consulta roda mesmo assim. */
    const next = last.then(task, task);
    last = next.catch(() => undefined);
    return next;
  };
}

export class SerializedPrismaPg extends PrismaPg {
  override async connect() {
    const adapter = await super.connect();
    const start = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolationLevel) => {
      const transaction = await start(isolationLevel);
      const queue = oneAtATime();
      const queryRaw = transaction.queryRaw.bind(transaction);
      const executeRaw = transaction.executeRaw.bind(transaction);
      transaction.queryRaw = (query) => queue(() => queryRaw(query));
      transaction.executeRaw = (query) => queue(() => executeRaw(query));
      return transaction;
    };
    return adapter;
  }
}
