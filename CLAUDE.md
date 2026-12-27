# PerschEduca

Sistema de gestão escolar em um único projeto Next.js. O plano completo está em `PLANO_EXECUCAO.md` e o andamento em `PROGRESSO.md`.

## Regras

- Executar somente a fase pedida. Não antecipar funcionalidades.
- Só Next.js: não criar API separada (NestJS, Express, Fastify etc.).
- TypeScript em modo `strict`. Sem `any`.
- Interface, mensagens e documentação em português do Brasil. Código (nomes) em inglês.
- Regra de negócio fica em `src/modules/*/service.ts`, nunca em componente, Server Action ou Route Handler.
- Toda operação segue: autenticar → autorizar → validar (Zod) → serviço → auditoria.
- Todo acesso a dados de escola passa por `withTenant()`.
- Notas e valores em `Decimal`, nunca `float`.
- SQL: comentários sempre com `/* */`, nunca `--`. Sem aliases de tabela ou CTE: referenciar sempre pelo nome original.
- Não registrar em log: nome, documento, nota ou outro dado pessoal.
- Só marcar tarefa como concluída com `lint`, `typecheck`, testes e `build` passando. Atualizar o PROGRESSO.md.
- Se uma regra de negócio estiver ambígua, perguntar. Não inventar.
- Antes de usar uma biblioteca, conferir a documentação da versão instalada.

@AGENTS.md
