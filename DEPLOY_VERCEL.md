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

| Variável                 | Como montar                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `MIGRATION_DATABASE_URL` | endereço **sem** pooling, como veio (`neondb_owner`)                                    |
| `DATABASE_URL`           | endereço **com** pooling, trocando usuário e senha por `persch_app` e a senha do item 3 |

Nas duas, o final deve ser `?sslmode=verify-full` (apague o que vier depois do `?`). Exemplo fictício:

```text
MIGRATION_DATABASE_URL=postgresql://neondb_owner:senhaficticia@ep-exemplo-123.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full
DATABASE_URL=postgresql://persch_app:outrasenhaficticia@ep-exemplo-123-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full
```

Não precisa criar tabelas: o primeiro deploy faz isso.

## Passo 2: arquivos (Cloudflare R2)

1. No painel da Cloudflare, abra **R2 Object Storage** (pode pedir uma forma de pagamento para ativar).
2. **Create bucket**, nome `persch`. Deixe privado.
3. Em **Manage API Tokens → Create API token**, dê permissão **Object Read & Write** só para esse bucket.
4. Anote:
   - `S3_ENDPOINT` = `https://ID_DA_CONTA.r2.cloudflarestorage.com`
   - `S3_ACCESS_KEY_ID` = Access Key ID
   - `S3_SECRET_ACCESS_KEY` = Secret Access Key (aparece uma vez só)
   - `S3_BUCKET` = `persch`

## Passo 3: e-mail (Resend)

1. Crie a conta, vá em **Domains → Add Domain** e cadastre os registros DNS que ele pedir.
2. Espere o domínio ficar **Verified**.
3. Em **API Keys**, crie uma chave.
4. Anote:
   - `SMTP_URL` = `smtps://resend:SUA_CHAVE@smtp.resend.com:465`
   - `MAIL_FROM` = `PerschEduca <nao-responda@seudominio.com.br>`

Sem um domínio verificado, os convites não chegam a outras pessoas. Outro serviço com SMTP (Brevo, Amazon SES) também serve.

## Passo 4: gerar os segredos

Rode duas vezes e use um valor em `BETTER_AUTH_SECRET` e outro em `PAYMENT_WEBHOOK_SECRET`:

```bash
openssl rand -hex 32
```

Opcional, para os avisos por push:

```bash
npx web-push generate-vapid-keys
```

## Passo 5: Vercel

1. Entre em https://vercel.com com a conta do GitHub.
2. **Add New → Project** e importe `thiagopersch/perscheduca`.
3. Framework: **Next.js**. Não mude os comandos de build. A versão do Node (24) vem do `package.json`.
4. Antes de clicar em Deploy, abra **Environment Variables** e cadastre:

| Variável                                                               | Valor                                                  | Obrigatória           |
| ---------------------------------------------------------------------- | ------------------------------------------------------ | --------------------- |
| `DATABASE_URL`                                                         | passo 1                                                | sim                   |
| `MIGRATION_DATABASE_URL`                                               | passo 1                                                | sim                   |
| `BETTER_AUTH_SECRET`                                                   | passo 4                                                | sim                   |
| `BETTER_AUTH_URL`                                                      | `https://nome-do-projeto.vercel.app`, sem barra no fim | sim                   |
| `SMTP_URL`                                                             | passo 3                                                | sim                   |
| `MAIL_FROM`                                                            | passo 3                                                | sim                   |
| `ADMIN_EMAIL`                                                          | o seu e-mail                                           | no primeiro deploy    |
| `ADMIN_PASSWORD`                                                       | senha com 12 caracteres ou mais                        | no primeiro deploy    |
| `ADMIN_NAME`                                                           | o seu nome                                             | não                   |
| `ADMIN_NETWORK_NAME`                                                   | nome da rede (não há tela para mudar depois)           | não                   |
| `PAYMENT_WEBHOOK_SECRET`                                               | passo 4 (32 caracteres ou mais)                        | não                   |
| `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET` | passo 2                                                | para boletins em lote |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`                                | passo 4                                                | não                   |
| `VAPID_SUBJECT`                                                        | `mailto:contato@seudominio.com.br`                     | não                   |

Não cadastre variável opcional vazia: deixe de fora. Marque-as só para **Production**.

5. Clique em **Deploy**. No log do build deve aparecer:

```text
All migrations have been successfully applied.
Administrador criado. Entre com ADMIN_EMAIL e ADMIN_PASSWORD.
```

6. Confira o endereço em **Settings → Domains**. Se for diferente do que você pôs em `BETTER_AUTH_URL`, corrija a variável e faça **Redeploy**.
7. Em **Settings → Functions**, escolha a região mais próxima do banco (`gru1` para São Paulo) e faça **Redeploy**.

## Passo 6: primeiro acesso

1. Abra o endereço e entre com `ADMIN_EMAIL` e `ADMIN_PASSWORD`. Esse é o **administrador da rede**, o perfil mais alto.
2. **Apague `ADMIN_PASSWORD` da Vercel**.
3. Cadastre uma escola.
4. Convide um segundo usuário e veja se o e-mail chega.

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
| Convite não chega                                  | domínio não verificado ou `SMTP_URL` errada                          |
