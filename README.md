# PerschEduca

Sistema de gestão escolar (Next.js, PostgreSQL, Prisma, Better Auth).

- Plano: [`PLANO_EXECUCAO.md`](PLANO_EXECUCAO.md)
- Andamento: [`PROGRESSO.md`](PROGRESSO.md)

## Rodar localmente

Precisa de Node 24 e Docker.

1. Copie `.env.example` para `.env` e troque os valores `troque-me`.
2. Suba os serviços:

```bash
docker compose up -d --wait
```

3. Instale as dependências:

```bash
npm install
```

4. Crie as tabelas:

```bash
npm run db:deploy
```

5. Opcional: escola de demonstração e um usuário por perfil (`admin@`, `direcao@`, `secretaria@`, `professor@` e `familia@demo.test`, com a senha de `SEED_PASSWORD`):

```bash
npm run db:seed
```

Para testar a importação, envie `exemplos/alunos-500.csv` em **Alunos → Importar planilha**.

6. Inicie a aplicação em http://localhost:3000:

```bash
npm run dev
```

Os e-mails de teste chegam em http://localhost:8025.

## Criar uma rede

```bash
npm run tenant:create -- "Nome da rede" admin@escola.com.br
```

O administrador recebe um convite por e-mail.

## Verificações

```bash
npm run format:check && npm run lint && npm run typecheck && npm test && npm run build
```

Os testes usam o banco `persch_test`, então o PostgreSQL e o armazenamento precisam estar no ar.

O teste ponta a ponta usa o Google Chrome instalado e cria uma rede fictícia no banco local:

```bash
npm run test:e2e
```

## Backup

O serviço `backup` do Docker Compose grava um `pg_dump` por dia em `./backups` e mantém 14 dias. Para conferir se um backup restaura:

```bash
sh scripts/test-restore.sh
```

## Banco de dados e isolamento

- `persch_owner` é dono das tabelas e só roda migrations e tarefas administrativas.
- `persch_app` é o usuário da aplicação. O Row Level Security vale para ele.
- Dados de escola só por `withTenant()` (`src/lib/tenant.ts`).
- Toda tabela nova com `tenant_id` precisa habilitar RLS e criar a política na própria migration.

Os usuários do banco são criados por `docker/postgres/init/01-roles.sh` só na primeira subida do volume.
