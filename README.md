# PerschEduca

Sistema de gestão escolar (Next.js, PostgreSQL, Prisma, Better Auth).

- Plano: [`PLANO_EXECUCAO.md`](PLANO_EXECUCAO.md)
- Andamento: [`PROGRESSO.md`](PROGRESSO.md)
- Publicação (Neon + Vercel): [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md)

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

5. Crie o seu administrador, com `ADMIN_EMAIL` e `ADMIN_PASSWORD` do `.env`. Em um banco vazio, `npm run build` já faz isso sozinho.

```bash
npm run db:seed
```

Opcional, só em banco local: escola de demonstração e um usuário por perfil (`admin@`, `direcao@`, `secretaria@`, `professor@` e `familia@demo.test`, com a senha de `SEED_PASSWORD`):

```bash
npm run db:seed:demo
```

Para testar a importação, envie `exemplos/alunos-500.csv` em **Alunos → Importar planilha**.

6. Inicie a aplicação em http://localhost:3000:

```bash
npm run dev
```

Os e-mails de teste chegam em http://localhost:8025.

## Configurações da rede

E-mail (SMTP), armazenamento de arquivos, avisos por push e o segredo do webhook de pagamento são definidos por rede, em **Configurações** (só o administrador da rede). Senhas e chaves ficam criptografadas no banco com `APP_ENCRYPTION_KEY` e não voltam para a tela.

Na rede de demonstração, `npm run db:seed:demo` já aponta para o e-mail e o armazenamento locais. Em outra rede local, use servidor `mail.localhost`, porta `1025`, e armazenamento `http://s3.localhost:8333`.

## Rodar tudo no Docker (desenvolvimento)

Com o `.env` pronto, um comando sobe o banco, o e-mail, o armazenamento e a aplicação em http://localhost:3000:

```bash
npm run docker:dev
```

As mudanças em `src/` e `public/` aparecem no navegador sem recarregar. Mudança em `prisma/`, `scripts/` ou `next.config.ts` reinicia o contêiner, e em `package.json` reconstrói a imagem. Use este modo **ou** `npm run dev`, não os dois: ambos usam a porta 3000. Para parar, `Ctrl+C`.

## Criar outra rede

```bash
npm run tenant:create -- "Nome da rede" admin@escola.com.br
```

Uma rede nova ainda não tem e-mail configurado, então o comando mostra o link do convite para você enviar ao administrador.

## Verificações

`npm run build` aplica as migrations pendentes no banco de `MIGRATION_DATABASE_URL` antes de compilar e, se o banco estiver vazio, cria o primeiro administrador.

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
