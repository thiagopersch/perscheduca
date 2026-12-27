# Progresso

Plano completo em [`PLANO_EXECUCAO.md`](PLANO_EXECUCAO.md).

## Fase 0: fundação (concluída)

- [x] Projeto Next.js, lint, formatação, CI
- [x] Docker Compose: PostgreSQL e armazenamento de arquivos
- [x] Prisma, migrations, usuários do banco e RLS
- [x] Autenticação, perfis, permissões e convite de usuário
- [x] Auditoria e logs
- [x] Layout base por perfil

**Critério de pronto:** atendido. `src/lib/tenant.test.ts` prova que a rede A não lê, não inclui, não altera e não apaga dados da rede B.

### Decisões tomadas

- `cacheComponents` desligado, para não haver cache implícito entre redes.
- Armazenamento local com SeaweedFS (compatível com S3). Ainda não há código de upload.
- E-mail por SMTP (Mailpit local). Qualquer provedor com SMTP serve.
- `Role` é um enum, não uma tabela.
- Contas só nascem por convite (validade de 7 dias, uso único). Senha com no mínimo 12 caracteres.
- Login, recuperação e redefinição de senha usam a rota do Better Auth, que aplica limite de tentativas.

### Ressalvas

- O CI roda no GitHub a cada envio para `main` e em pull requests. Não inclui o teste ponta a ponta.
- A regra "banco só por `withTenant()`" é garantida por `src/lib/architecture.test.ts`, não pelo ESLint.
- O limite de tentativas fica em memória: vale para um único servidor.

### A confirmar

- [ ] Quem pode convidar usuários? Hoje: só o admin da rede.
- [x] Direção, coordenação e secretaria atuam só nas suas escolas (confirmado em 26/12/2026).

### Regra confirmada: escopo por escola (aplicada na Fase 1)

- Direção, coordenação e secretaria só leem e gravam dados das escolas às quais estão vinculadas. Uma pessoa pode ter mais de uma escola.
- O admin da rede continua vendo todas. Professor e família continuam limitados pelo que é deles (seção 5 do plano).
- O vínculo e o convite desses perfis passam a indicar as escolas. Sem escola vinculada, não há acesso.
- O RLS separa redes, não escolas: o filtro por escola fica no `service.ts`, com teste provando que uma escola não acessa a outra.

## Fase 1: cadastros (concluída)

- [x] Escola, ano letivo, períodos e calendário
- [x] Cursos, séries, disciplinas e matriz curricular
- [x] Alunos e responsáveis
- [x] Professores e disciplinas que lecionam
- [x] Importação de CSV/XLSX com pré-visualização e erros por linha
- [x] Seed com uma escola de demonstração

**Critério de pronto:** atendido com `exemplos/alunos-500.csv` (500 alunos fictícios), em teste automatizado e no navegador.

### Decisões tomadas

- A atribuição de aulas passou para a Fase 2, porque depende de turmas.
- Cursos, séries e disciplinas valem para a rede; a matriz é por escola e ano letivo.
- O aluno é cadastrado em uma escola, mesmo antes da matrícula.
- Dia letivo: segunda a sexta dentro de um período, menos feriados e recessos, mais dias extras.
- Só o admin da rede cria escolas. A direção edita as dela.
- A importação é tudo ou nada: com qualquer linha com erro, nada é gravado.
- A validação dos formulários de cadastro acontece no servidor.

### Ressalvas

- A importação de alunos (com responsáveis) e de professores aceita até 2.000 linhas e 900 KB.
- Professor ainda não é ligado ao usuário que faz login. Isso é necessário até a Fase 3.

### A confirmar

- [x] Só o admin da rede cria cursos, séries e disciplinas (confirmado em 26/12/2026). A direção consulta e monta a matriz da sua escola.
- [ ] Na importação, mesmo nome e nascimento na mesma escola conta como aluno repetido. Está certo?
- [ ] Um CPF de responsável já cadastrado é reaproveitado em qualquer escola da rede, e os dados digitados são ignorados. Está certo?

## Fase 2: matrícula (concluída, aguardando revisão)

- [x] Turmas, com capacidade
- [x] Atribuição de aulas aos professores (vinda da Fase 1)
- [x] Matrícula, enturmação em lote, transferência e cancelamento
- [x] Busca global por aluno

**Critério de pronto:** atendido. `src/modules/enrollment/enrollment.test.ts` prova que não há matrícula duplicada no mesmo ano, inclusive com pedidos simultâneos, e que cada mudança fica no histórico.

### Decisões tomadas (confirmadas no plano da fase)

- Uma matrícula ativa por aluno por ano na rede inteira, garantida por índice no banco.
- Turma cheia bloqueia. Para abrir vaga, a direção aumenta a capacidade.
- Na transferência, a origem registra a saída e o destino faz a nova matrícula, achando o aluno pelo CPF ou código.
- Um professor por disciplina em cada turma.

### Decisões tomadas durante a execução (a revisar)

- A escola de origem continua vendo nome, nascimento e o histórico que aconteceu nela. Não vê responsáveis nem o que veio depois (confirmado em 26/12/2026).
- O aluno com matrícula ativa não muda de escola pela tela de cadastro.
- A data da matrícula e das mudanças precisa ser do ano letivo ou do ano anterior.
- O histórico guarda o nome da turma da época e não pode ser alterado nem apagado.

### Ressalvas

- Aluno sem CPF e sem código não pode ser recebido por outra escola: preencha um dos dois antes.
- A lista para enturmar mostra até 200 alunos por vez.
- A atribuição de aulas não exige que a disciplina esteja no cadastro do professor.

## Fase 3: professor (concluída, aguardando revisão)

- [x] Chamada no celular
- [x] Chamada offline: fila no IndexedDB com chave de idempotência, sincroniza ao reconectar e ao abrir o app
- [x] Avaliações, notas e recuperação
- [x] Cálculo de médias e frequência, com testes dos casos-limite
- [x] Fechamento e reabertura de período

**Critério de pronto:** sincronizar duas vezes não duplica (testado). O tempo de uma chamada de 35 alunos não foi cronometrado; ela começa com todos presentes e exige um toque por falta e um para salvar.

### Decisões confirmadas

- Chamada por dia ou por aula, configurável por série (padrão: por aula).
- Média do período ponderada pelo peso, com uma casa, arredondando 0,05 para cima. Recuperação substitui se for maior.
- Média anual dos períodos mais exame final: (média + exame) / 2 >= 5,0. Os valores são configuráveis no ano letivo.

### Decisões tomadas durante a execução (a revisar)

- O professor é reconhecido pelo e-mail do cadastro igual ao do acesso.
- Frequência geral do ano = aulas presentes / aulas dadas (ou dias, na chamada por dia), truncada em uma casa. Não há falta justificada.
- Quem fecha e reabre período é a direção ou o admin da rede.
- Para fechar, toda disciplina da matriz precisa de avaliação e de nota para quem já estava na turma na data dela.

### Pendências

- **Avaliação por conceito:** o plano cita como opção, mas não define a escala. Preciso da tabela de conceitos.
- Abrir a chamada com o aparelho totalmente desconectado não foi testado no navegador; o envio com a rede bloqueada foi.

## Fase 4: documentos (concluída, aguardando revisão)

- [x] Boletim, histórico e declaração de matrícula em PDF
- [x] Geração em lote na fila (pg-boss), com arquivo no armazenamento S3 e URL assinada
- [x] Teste ponta a ponta (`npm run test:e2e`): matricular, chamada, nota, fechar e boletim
- [x] Backup diário (serviço `backup` do Docker Compose) e restauração testada (`sh scripts/test-restore.sh`)

### Ressalvas

- Os modelos de boletim, histórico e declaração são iniciais: a escola precisa conferir o texto e os campos exigidos antes de usar como documento oficial.
- O backup fica na própria máquina, em `./backups`. Em produção, copie para outro lugar. Os PDFs em lote não entram no backup porque podem ser gerados de novo.
- O teste ponta a ponta usa o Chrome instalado e cria uma rede fictícia a cada execução no banco local.

## Fase 5: rotina pedagógica (concluída, aguardando revisão)

- [x] Diário de classe (conteúdo junto da chamada) e planejamento de aula
- [x] Grade de horários com alerta de conflito de professor
- [x] Ocorrências e acompanhamento pedagógico
- [x] Painel da direção: faltas abaixo do mínimo, médias baixas e diários atrasados

Decisão: o diário fica atrasado 3 dias letivos depois da aula prevista na grade, se não houver conteúdo registrado.

## Fase 6: família e comunicação (parcial: falta o WhatsApp)

- [x] Portal do responsável e do aluno: boletim, frequência, recados e boletim em PDF
- [x] Comunicados com confirmação de leitura
- [x] Avisos por e-mail e por push (push só com as chaves `VAPID_*` configuradas)
- [ ] WhatsApp pela API oficial: precisa de conta comercial aprovada e modelos de mensagem
- [x] Rematrícula online: o responsável pede, a secretaria aprova escolhendo a turma
- [x] Teste: a família vê só os próprios alunos

### Decisões

- O acesso é pelo e-mail: o do responsável ou o do aluno precisa ser o mesmo do convite.
- Rematrícula é pedida só por responsável, nunca pelo aluno.
- Comunicados são publicados pela administração da rede e pela direção. A secretaria não publica.
- E-mail e push não levam o texto do comunicado nem dados de aluno.

### Não verificado

- O envio de push em um aparelho real.

## Fase 7: financeiro (concluída com provedor simulado)

- [x] Planos, contratos, bolsas e descontos
- [x] Mensalidades com Pix e boleto pelo provedor **simulado** (os códigos não podem ser pagos)
- [x] Webhook assinado (HMAC) e idempotente, com baixa automática
- [x] Inadimplência e conciliação do mês, com exportação CSV
- [ ] Provedor real: falta escolher e abrir a conta. Ele entra em `src/modules/finance/provider.ts`
- [ ] Conferir a conciliação de um mês com um extrato de verdade

### Decisões

- Multa de 2% e juros de 1% ao mês, por dia de atraso, configuráveis por plano.
- Vencimento em sábado ou domingo pode ser pago na segunda sem encargos. **Feriados não são considerados.**
- Pagamento a menor ou de mensalidade cancelada fica registrado sem dar baixa e aparece na conciliação.
- Cancelar o contrato cancela o que ainda vai vencer. O atrasado continua devido.
- Financeiro é visto pela administração da rede e pela direção. A secretaria não acessa. Na família, só o responsável vê valores.

## Fase 8: rede pública (parcial: falta o Educacenso)

- [x] Várias escolas: vagas por escola e turma e transferências do ano
- [ ] Exportação do Educacenso: **aguardando o leiaute oficial do INEP** (decisão: não codificar sem ele)
- [x] Relatório mensal de frequência do Bolsa Família, com CSV (NIS no cadastro do aluno)

### A confirmar

- Mínimos usados no relatório: 60% aos 4 e 5 anos e 75% dos 6 aos 18 (Lei 14.601/2023). Confira com quem faz o envio no Sistema Presença.
- O relatório não envia nada ao governo: o lançamento no sistema oficial continua manual.

## Fase 9: diferenciais (só com cliente pedindo)

- [ ] Alerta de risco de evasão
- [ ] Montagem automática de horários
- [ ] Biblioteca, transporte e merenda
- [ ] Atividades online ou Google Classroom
- [ ] Assinatura eletrônica de contratos
- [ ] CRM de captação
- [ ] API pública
- [ ] Assistente com IA para pareceres

## Plano do restante (pedido em 26/12/2026: implementar as fases seguintes sem parar, perguntando só em caso de dúvida)

Cada fase termina com testes, lint, tipos, build, PROGRESSO.md atualizado e commit.

1. **Fase 3:** ligar o professor ao login, regras de avaliação, chamada no celular, chamada offline (PWA e IndexedDB), notas com salvamento automático, médias, frequência, fechamento e reabertura.
2. **Fase 4:** boletim, histórico e declarações em PDF, fila com pg-boss, teste ponta a ponta com Playwright, backup com teste de restauração.
3. **Fase 5:** diário de classe, planejamento, grade de horários com conflito, ocorrências e painel da direção.
4. **Fase 6:** portal da família, comunicados com confirmação de leitura, web push e e-mail, rematrícula online.
5. **Fase 7:** planos, contratos, bolsas, mensalidades, provedor de pagamento, webhook e inadimplência.
6. **Fase 8:** vagas e transferências na rede, Educacenso e frequência do Bolsa Família.
7. **Fase 9:** nada sem um cliente pedindo, como diz o plano.

Depende de algo de fora: conta no provedor de pagamento (Fase 7), conta oficial do WhatsApp (Fase 6), leiaute do INEP (Fase 8) e um servidor de hospedagem (Fase 4 em diante, para o backup real).

## Situação em 27/12/2026

As fases 3 a 8 foram implementadas. `npm run test:e2e` percorre matrícula, chamada, nota, fechamento, boletim, lote pela fila, comunicado, telas da gestão e do professor e o portal da família.

### O que falta, e depende de algo de fora

- Leiaute oficial do Educacenso (INEP).
- Conta no provedor de pagamento e um extrato real para conferir a conciliação.
- Conta oficial do WhatsApp.
- Servidor de hospedagem, para o backup sair da máquina.

### O que falta conferir

- Teste ponta a ponta no CI: hoje só roda na máquina local.
- Envio de push em aparelho real e abertura da chamada totalmente sem conexão.
- Tempo de uma chamada com 35 alunos no celular.
- Textos e campos do boletim, do histórico e da declaração, com a escola.
- Tabela de notas por conceito, se alguma série usar.

## Complementos (28/12/2026)

- [x] Editar, excluir e inativar curso, série, disciplina, escola, turma, aluno e professor
- [x] Retirar o acesso de uma pessoa, ou só uma escola dela (tela Pessoas, só o admin da rede)
- [x] Salas, com sala fixa por turma e aviso de conflito de turno e de lotação
- [x] Importação de professores por planilha
- [x] LGPD: consentimento, exportação (JSON) e anonimização
- [x] Aviso do `pg` resolvido em `src/lib/serialized-adapter.ts` (remover quando o Prisma fizer isso)
- [x] Chamada aberta sem conexão, testada com o servidor de produção (`e2e/offline.spec.ts`)

### Decisões confirmadas

- Excluir: sem histórico, apaga; com histórico, inativa e pode ser reativado.
- Anonimização por inteiro só para quem nunca teve matrícula. Com histórico, sai só o contato.
- Consentimentos: uso de imagem, comunicação opcional e dados de saúde (só a autorização).
- Sala fixa por turma; conflito e lotação geram aviso, não bloqueio.

### Decisões tomadas durante a execução (a revisar)

- Quem tem contrato financeiro é tratado como "com histórico" na anonimização.
- Não se anonimiza nem se exclui aluno com matrícula ativa.
- Excluir aluno é da direção e do admin; a secretaria não exclui. Excluir escola é só do admin.
- Exportar dados é do admin e da direção; anonimizar, só do admin. A secretaria registra consentimento.
- A família não registra o consentimento pelo portal: a secretaria registra o que o responsável informar.
- Exportação cobre alunos (com responsáveis). Não há exportação dos dados de professor ou usuário.

### Teste sem conexão

`npm run build && npm start`, e em outro terminal `E2E_OFFLINE=1 npx playwright test offline`.
O erro "destination stream errored" do servidor de desenvolvimento aparece quando o navegador troca de
página enquanto a anterior ainda chega (causa provável); nenhum teste falha por causa dele.

## Publicação (28/12/2026)

- [x] No banco vazio, o build cria o primeiro administrador (`ADMIN_*` no ambiente); `npm run db:seed` faz o mesmo à mão
- [x] `npm run build` aplica as migrations pendentes (`scripts/prepare-database.mjs`); pré-visualizações não mexem no banco
- [x] Node fixado em 24 e roteiro da Vercel em `DEPLOY_VERCEL.md` (ainda não testado em publicação real)

Pendente: na Vercel, a fila dos boletins em lote e dos avisos não tem servidor ligado para rodar.

- [x] Aplicação no Docker com recarga automática (`npm run docker:dev`); o service worker não guarda mais os arquivos do app em desenvolvimento
- [x] Neon (27/12/2026): `neon.ts`, `persch_app` em produção, 12 migrations e administrador; 130 testes passaram numa branch temporária (apagada depois)
- [x] Pool de conexões ligado ao Fluid compute da Vercel (`attachDatabasePool`)

## Configurações pela tela (27/12/2026)

- [x] E-mail, armazenamento, push e webhook de pagamento por rede, em Configurações; segredos com AES-256-GCM e RLS
- [x] No ambiente ficam só banco, `BETTER_AUTH_*`, `APP_ENCRYPTION_KEY` e, no primeiro acesso, `ADMIN_*`
- O pagamento continua simulado. Há botões para testar o e-mail (envia ao próprio administrador) e o armazenamento.
