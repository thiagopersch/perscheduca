# Manual de publicação: Neon + Vercel

Do zero até entrar no sistema publicado. Ainda não foi testado em uma publicação real, e os nomes de botões dos sites podem ter mudado.

**Você vai criar contas em:** GitHub (já tem), [Neon](https://neon.com) (banco), [Cloudflare R2](https://dash.cloudflare.com) (arquivos), um serviço de e-mail ([Resend](https://resend.com) no exemplo) e [Vercel](https://vercel.com).

## Antes de começar

A geração de boletins em lote e o aviso de comunicados (e-mail e push) usam uma fila que precisa de um servidor sempre ligado. Na Vercel a função para depois da resposta. O esperado é o lote ficar em "Gerando..." e os avisos atrasarem ou não saírem. O restante do sistema não usa a fila. Para ter tudo funcionando, é preciso adaptar os dois recursos ou publicar em um servidor próprio (`npm run build && npm start`).

O pagamento usa um provedor **simulado**: os códigos de Pix e boleto não podem ser pagos.

Abra um bloco de notas e vá anotando os valores de cada passo. Não salve esse arquivo dentro do projeto.

## Passo 0: conferir o GitHub

A Vercel publica o que está no GitHub. Confira se não falta enviar nada:

```bash
git status
```

A resposta deve dizer que não há nada para commitar e que a branch está em dia com `origin/main`.

## Passo 1: banco (Neon)

> **Seu projeto no Neon já está preparado** (27/12/2026): projeto `perscheduca`, branch `production`,
> região `us-east-2` (Ohio), usuário `persch_app` criado, migrations aplicadas e administrador criado.
> Não repita os comandos deste passo. As duas URLs estão no arquivo `.env.neon`, na raiz do projeto
> (fora do Git): copie `DATABASE_URL` e `MIGRATION_DATABASE_URL` para a Vercel. Lá, escolha a região
> de funções `cle1` (Cleveland), a mais próxima do banco.
>
> `neon.ts` declara os serviços do Neon usados (só o Postgres). Não rode `neon env pull` sem
> `--file .env.neon`: ele trocaria a `DATABASE_URL` do seu `.env` local pela do usuário dono do banco,
> que ignora o isolamento entre redes.

1. Entre em https://neon.com e clique em **New project**.
2. Nome: `perscheduca`. PostgreSQL: **18**. Região: **São Paulo**, se houver.
3. Abra o **SQL Editor**. Gere uma senha no seu terminal:

```bash
openssl rand -hex 32
```

4. No SQL Editor, crie o usuário da aplicação com essa senha:

```sql
CREATE ROLE persch_app LOGIN PASSWORD 'cole-a-senha-aqui';
```

> Crie **pelo SQL Editor**, nunca pela tela "Roles": usuários criados pela tela ignoram o isolamento entre redes.

5. Confira. O resultado precisa ser `false`:

```sql
SELECT rolbypassrls FROM pg_roles WHERE rolname = 'persch_app';
```

6. Clique em **Connect** e escolha o usuário `neondb_owner`. Copie o endereço duas vezes: uma com **Connection pooling** desligado e outra ligado (o ligado tem `-pooler` no nome do servidor).
7. Monte as duas variáveis:

| Variável                 | Valor                                                  | Obrigatória        |
| ------------------------ | ------------------------------------------------------ | ------------------ |
| `DATABASE_URL`           | passo 1                                                | sim                |
| `MIGRATION_DATABASE_URL` | passo 1                                                | sim                |
| `BETTER_AUTH_SECRET`     | passo 4                                                | sim                |
| `BETTER_AUTH_URL`        | `https://nome-do-projeto.vercel.app`, sem barra no fim | sim                |
| `APP_ENCRYPTION_KEY`     | passo 4 (64 caracteres hexadecimais)                   | sim                |
| `ADMIN_EMAIL`            | o seu e-mail                                           | só com banco vazio |
| `ADMIN_PASSWORD`         | senha com 12 caracteres ou mais                        | só com banco vazio |
| `ADMIN_NAME`             | o seu nome                                             | não                |
| `ADMIN_NETWORK_NAME`     | nome da rede (não há tela para mudar depois)           | não                |

E-mail, arquivos, push e pagamento **não** vão na Vercel: são configurados no próprio sistema.

Não cadastre variável opcional vazia: deixe de fora. Marque-as só para **Production**.

5. Clique em **Deploy**. No log do build deve aparecer:

```text
All migrations have been successfully applied.
Administrador criado. Entre com ADMIN_EMAIL e ADMIN_PASSWORD.
```

6. Confira o endereço em **Settings → Domains**. Se for diferente do que você pôs em `BETTER_AUTH_URL`, corrija a variável e faça **Redeploy**.
7. Em **Settings → Functions**, escolha a região mais próxima do banco (`gru1` para São Paulo) e faça **Redeploy**.

## Passo 6: primeiro acesso

1. Abra o endereço e entre com o e-mail e a senha do administrador (`ADMIN_*`). Esse é o **administrador da rede**, o perfil mais alto.
2. Se cadastrou `ADMIN_PASSWORD` na Vercel, **apague**.
3. Abra **Configurações** e preencha:
   - **E-mail** com os dados do passo 3. Até lá, convites e "Esqueci a senha" não enviam nada.
   - **Arquivos** com os dados do passo 2 (região `auto`).
   - **Chaves de push**, opcional: informe um contato e clique em **Gerar chaves novas**.
   - **Segredo do webhook**, opcional: um valor de `openssl rand -hex 32`, o mesmo que o provedor de pagamento usar para assinar.
4. Use **Enviar e-mail de teste** e **Testar armazenamento** para conferir.
5. Cadastre uma escola.
6. Convide um segundo usuário e veja se o e-mail chega.

Cada rede tem a própria configuração. Os endereços de e-mail e de arquivos precisam ser públicos; em um servidor próprio que use a rede interna, defina `ALLOW_PRIVATE_SERVICE_HOSTS=true`.

## Depois da primeira vez

Para atualizar o sistema, envie o código ao GitHub:

```bash
git push
```

A Vercel faz o build sozinha. O build aplica **só as migrations novas** e não cria mais nada.

- Toda mudança no `schema.prisma` precisa ter a migration criada (`npm run db:migrate`) e commitada.
- Se uma migration falhar, o build falha e o site antigo continua no ar.
- As migrations rodam antes de a versão nova entrar no ar. Cuidado com as que apagam ou renomeiam colunas.
- Voltar para uma versão anterior na Vercel **não desfaz** migrations. Antes de publicar uma mudança de banco, confira o backup no Neon.
- Pré-visualizações (Preview) não mexem no banco e, sem variáveis próprias, não funcionam para uso.

## Criar o administrador à mão

Se precisar, rode do seu computador. Crie o arquivo `.env.producao` (o Git o ignora) com `MIGRATION_DATABASE_URL` de produção e as variáveis `ADMIN_*`, cada valor entre aspas simples:

```bash
( set -a; . ./.env.producao; set +a; npm run db:seed )
```

Ele nunca troca uma senha que já existe (para isso, use "Esqueci a senha"). Apague o arquivo ao terminar.

## Se der errado

| Sintoma                                            | Provável causa                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| Build falha com "Defina MIGRATION_DATABASE_URL"    | variável não cadastrada em Production                                |
| Migration falha citando `persch_app`               | o usuário não foi criado (passo 1, item 4)                           |
| "Variáveis de ambiente ausentes ou inválidas: ..." | a mensagem lista os nomes a corrigir                                 |
| Build passou, mas o administrador não foi criado   | faltaram `ADMIN_EMAIL` ou `ADMIN_PASSWORD`: cadastre e faça Redeploy |
| Login não mantém a sessão                          | `BETTER_AUTH_URL` diferente do endereço aberto                       |
| Convite não chega                                  | e-mail não configurado em Configurações ou domínio não verificado    |
