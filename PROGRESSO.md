# Progresso

Plano completo em [`PLANO_EXECUCAO.md`](PLANO_EXECUCAO.md).

## Fase 0: fundação (concluída, aguardando revisão)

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

- O CI nunca rodou: o projeto ainda não tem repositório remoto.
- A regra "banco só por `withTenant()`" é garantida por `src/lib/architecture.test.ts`, não pelo ESLint.
- Não há tela para remover o vínculo de uma pessoa (não está no plano).
- LGPD (consentimento, exportação e anonimização) está na seção 3 do plano, mas em nenhuma fase.
- O limite de tentativas fica em memória: vale para um único servidor.

### A confirmar

- [ ] Quem pode convidar usuários? Hoje: só o admin da rede.
- [x] Direção, coordenação e secretaria atuam só nas suas escolas (confirmado em 26/12/2026).

### Regra confirmada: escopo por escola (aplicar na Fase 1)

- Direção, coordenação e secretaria só leem e gravam dados das escolas às quais estão vinculadas. Uma pessoa pode ter mais de uma escola.
- O admin da rede continua vendo todas. Professor e família continuam limitados pelo que é deles (seção 5 do plano).
- O vínculo e o convite desses perfis passam a indicar as escolas. Sem escola vinculada, não há acesso.
- O RLS separa redes, não escolas: o filtro por escola fica no `service.ts`, com teste provando que uma escola não acessa a outra.

## Fase 1: cadastros

- [ ] Escola, ano letivo, períodos e calendário
- [ ] Cursos, séries, disciplinas e matriz curricular
- [ ] Alunos e responsáveis
- [ ] Professores e atribuição de aulas
- [ ] Importação de CSV/XLSX com pré-visualização e erros por linha
- [ ] Seed com uma escola de demonstração

## Fase 2: matrícula

- [ ] Turmas, com capacidade
- [ ] Matrícula, enturmação em lote, transferência e cancelamento
- [ ] Busca global por aluno

## Fase 3: professor

- [ ] Chamada no celular
- [ ] Chamada offline com sincronização idempotente
- [ ] Avaliações, notas e recuperação
- [ ] Cálculo de médias e frequência
- [ ] Fechamento e reabertura de período

## Fase 4: documentos (fim do MVP)

- [ ] Boletim, histórico e declarações em PDF
- [ ] Geração em lote na fila
- [ ] Teste ponta a ponta
- [ ] Backup automático com restauração testada

## Fase 5: operação pedagógica

- [ ] Diário de classe e planejamento de aula
- [ ] Grade de horários com alerta de conflito
- [ ] Ocorrências e acompanhamento pedagógico
- [ ] Painel da direção

## Fase 6: família e comunicação

- [ ] Portal do responsável e do aluno
- [ ] Comunicados com confirmação de leitura
- [ ] Notificações por web push, e-mail e WhatsApp
- [ ] Rematrícula online

## Fase 7: financeiro (privada)

- [ ] Planos, contratos, bolsas e descontos
- [ ] Mensalidades, Pix e boleto
- [ ] Webhook assinado e idempotente
- [ ] Inadimplência e relatórios

## Fase 8: rede pública

- [ ] Gestão de várias escolas, vagas e transferências
- [ ] Exportação para o Educacenso
- [ ] Relatório de frequência para o Bolsa Família

## Fase 9: diferenciais (só com cliente pedindo)

- [ ] Alerta de risco de evasão
- [ ] Montagem automática de horários
- [ ] Biblioteca, transporte e merenda
- [ ] Atividades online ou Google Classroom
- [ ] Assinatura eletrônica de contratos
- [ ] CRM de captação
- [ ] API pública
- [ ] Assistente com IA para pareceres
