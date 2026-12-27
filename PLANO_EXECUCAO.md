# Plano de execução: sistema de gestão escolar

Documento para o Claude Code desenvolver a aplicação. Front-end e back-end em **um único projeto Next.js**.

## 0. Como usar (para quem pede)

1. Coloque este arquivo no projeto PerschEduca.
2. Primeiro pedido:

> Leia o PLANO_EXECUCAO.md inteiro. Crie o CLAUDE.md com as regras da seção 1 e o PROGRESSO.md com o checklist das fases. Depois execute somente a Fase 0 e pare para eu revisar.

3. Nos próximos: `Execute a Fase N do plano. Antes de codar, me mostre o plano da fase.`
4. Uma fase por vez. Faça commit ao fim de cada tarefa.

## 1. Regras para o Claude Code (copiar para o CLAUDE.md)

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

## 2. Stack

| Camada | Escolha |
| --- | --- |
| Aplicação | Next.js 16 (última correção de segurança), App Router, React, TypeScript |
| Leitura | Server Components |
| Escrita pela interface | Server Actions |
| Integrações, PDF, sync offline, webhooks | Route Handlers |
| Proteção de rotas | `proxy.ts` (só redirecionamento; a autorização real fica no serviço) |
| Banco | PostgreSQL |
| ORM | Prisma 7, versão fixada (`prisma@7` e `@prisma/client@7`; `@latest` instala a 8) |
| Autenticação | Better Auth |
| UI | Tailwind CSS + shadcn/ui |
| Formulários e validação | React Hook Form + Zod |
| Tabelas | TanStack Table |
| PDF | @react-pdf/renderer |
| Tarefas em segundo plano | pg-boss (usa o próprio PostgreSQL), iniciado em `instrumentation.ts` |
| Offline | PWA com Serwist + IndexedDB |
| Arquivos | Armazenamento compatível com S3, com URL assinada |
| Testes | Vitest e Playwright |
| Deploy | Docker com servidor Node (`next start`) |

O pg-boss exige servidor Node sempre ligado. Para publicar em ambiente serverless, troque a fila antes.

## 3. Arquitetura

```
src/
  app/
    (auth)/            login, recuperação de senha
    (secretaria)/
    (professor)/
    (gestao)/
    (familia)/         responsável e aluno
    api/               route handlers
  modules/
    identity/  school/  academic/  enrollment/  attendance/
    assessment/  documents/  communication/  finance/
      service.ts       regras de negócio
      repository.ts    consultas
      schemas.ts       validação Zod
      permissions.ts   quem pode o quê
      *.test.ts
  components/          componentes compartilhados
  lib/                 db, auth, tenant, audit, queue, storage
prisma/                schema, migrations, seed
```

Um módulo só acessa outro pelo `service.ts` dele.

### Multiescola e segurança

- `tenant` = rede ou mantenedora. Uma rede tem várias escolas.
- Toda tabela de negócio tem `tenant_id`, com Row Level Security.
- `withTenant(tenantId, fn)` abre uma transação, executa `select set_config('app.tenant_id', $1, true)` com parâmetro e roda `fn`.
- A aplicação conecta com um usuário do banco que **não** é dono das tabelas nem tem `BYPASSRLS`. Migrations usam outra conexão.
- Tabelas de usuário, sessão e vínculo usuário-rede são lidas antes de existir tenant: acesso só pelo módulo `identity`.
- O `tenant_id` vem sempre da sessão, nunca do navegador.
- LGPD: acesso mínimo por perfil, registro de consentimento, exportação e anonimização de dados.

## 4. Modelo de dados

| Área | Entidades |
| --- | --- |
| Identidade | Tenant, User, Membership, Role |
| Estrutura | School, AcademicYear, Term, CalendarDay, Room |
| Acadêmico | Course, GradeLevel, Subject, Curriculum, ClassGroup |
| Pessoas | Student, Guardian, StudentGuardian, Teacher, TeachingAssignment |
| Matrícula | Enrollment (aluno + turma + ano), EnrollmentHistory |
| Frequência | Lesson, AttendanceRecord |
| Avaliação | AssessmentRule, Assessment, Score, TermResult, FinalResult |
| Apoio | AuditLog, Attachment, Notification |

## 5. Perfis e permissões

| Ação | Admin da rede | Direção e coordenação | Secretaria | Professor | Família |
| --- | --- | --- | --- | --- | --- |
| Configurar escola e regras | Sim | Sim | Não | Não | Não |
| Matricular e emitir documentos | Sim | Sim | Sim | Não | Não |
| Lançar nota e frequência | Não | Corrigir | Não | Só suas turmas | Não |
| Ver boletim | Sim | Sim | Sim | Só suas disciplinas | Só seus alunos |

## 6. Regras de negócio padrão (todas configuráveis)

- Períodos: 4 bimestres (opção: 3 trimestres).
- Média mínima 6,0, escala de 0 a 10. Opção por conceito.
- Recuperação substitui a média do período se for maior.
- Frequência mínima de 75% da carga horária no fundamental e médio.
- Calendário: mínimo de 200 dias letivos. Carga horária anual configurável por etapa.
- Período fechado não aceita alteração sem reabertura, com motivo registrado.
- Aluno transferido mantém o histórico e sai da chamada a partir da data.

## 7. UX (vale em todas as telas)

- Cada perfil abre numa tela com as tarefas do dia.
- Professor: desenhar primeiro para celular. Chamada começa com todos presentes.
- Notas em grade tipo planilha, com salvamento automático, indicador "salvo" e desfazer.
- Botões com texto, menu curto, linguagem da escola.
- Toda tela trata: carregando, vazio (com próxima ação), erro (com como resolver) e sucesso.
- Ação destrutiva pede confirmação.
- WCAG 2.1 AA e áreas de toque de pelo menos 44px.

## 8. Fases de execução

### Fase 0: fundação
- [ ] Projeto Next.js, lint, formatação, CI
- [ ] Docker Compose: PostgreSQL e armazenamento de arquivos
- [ ] Prisma, migrations, usuários do banco e RLS
- [ ] Autenticação, perfis, permissões e convite de usuário
- [ ] Auditoria e logs
- [ ] Layout base por perfil

**Pronto quando:** um teste prova que a rede A não lê nem grava dados da rede B.

### Fase 1: cadastros
- [ ] Escola, ano letivo, períodos e calendário
- [ ] Cursos, séries, disciplinas e matriz curricular
- [ ] Alunos e responsáveis
- [ ] Professores e atribuição de aulas
- [ ] Importação de CSV/XLSX com pré-visualização e erros por linha
- [ ] Seed com uma escola de demonstração

**Pronto quando:** uma escola de 500 alunos é importada sem digitação manual.

### Fase 2: matrícula
- [ ] Turmas, com capacidade
- [ ] Matrícula, enturmação em lote, transferência e cancelamento
- [ ] Busca global por aluno

**Pronto quando:** não existe matrícula duplicada no mesmo ano e toda mudança fica no histórico.

### Fase 3: professor
- [ ] Chamada no celular
- [ ] Chamada offline: fila no IndexedDB com chave de idempotência, sincroniza ao reconectar e ao abrir o app
- [ ] Avaliações, notas e recuperação
- [ ] Cálculo de médias e frequência, com testes dos casos-limite
- [ ] Fechamento e reabertura de período

**Pronto quando:** a chamada de 35 alunos leva menos de 1 minuto e sincronizar duas vezes não duplica registro.

### Fase 4: documentos (fim do MVP)
- [ ] Boletim, histórico e declarações em PDF
- [ ] Geração em lote na fila
- [ ] Teste ponta a ponta: matricular → chamada → nota → fechar → boletim
- [ ] Backup automático com restauração testada

**Pronto quando:** uma escola piloto consegue fechar um bimestre inteiro.

### Fase 5: operação pedagógica
- [ ] Diário de classe e planejamento de aula
- [ ] Grade de horários com alerta de conflito
- [ ] Ocorrências e acompanhamento pedagógico
- [ ] Painel da direção: faltas, médias e diários atrasados

**Pronto quando:** a coordenação vê as pendências sem pedir planilha.

### Fase 6: família e comunicação
- [ ] Portal do responsável e do aluno
- [ ] Comunicados com confirmação de leitura
- [ ] Notificações por web push e e-mail; WhatsApp pela API oficial
- [ ] Rematrícula online

**Pronto quando:** um responsável vê só os próprios alunos, comprovado por teste.

### Fase 7: financeiro (privada)
- [ ] Planos, contratos, bolsas e descontos
- [ ] Mensalidades, Pix e boleto via provedor de pagamento (escolha a confirmar)
- [ ] Webhook assinado e idempotente, baixa automática
- [ ] Inadimplência e relatórios

**Pronto quando:** a conciliação de um mês bate com o extrato do provedor.

### Fase 8: rede pública
- [ ] Gestão de várias escolas, vagas e transferências
- [ ] Exportação para o Educacenso, seguindo o leiaute oficial do INEP vigente (baixar e anexar antes de codar)
- [ ] Relatório de frequência para o Bolsa Família

**Pronto quando:** o arquivo gerado passa na validação oficial.

### Fase 9: diferenciais (um por vez, só com cliente pedindo)
- [ ] Alerta de risco de evasão
- [ ] Montagem automática de horários
- [ ] Biblioteca, transporte e merenda
- [ ] Atividades online ou integração com Google Classroom
- [ ] Assinatura eletrônica de contratos
- [ ] CRM de captação
- [ ] API pública
- [ ] Assistente com IA para pareceres, sempre com revisão humana

## 9. Definição de pronto (toda tarefa)

- [ ] Permissão e isolamento por rede testados
- [ ] Entrada validada no servidor
- [ ] Alteração sensível registrada na auditoria
- [ ] Telas funcionam no celular e tratam os quatro estados da seção 7
- [ ] `lint`, `typecheck`, testes e `build` passando
- [ ] PROGRESSO.md atualizado

## 10. A confirmar antes da Fase 7

- Primeiro cliente: privada ou pública?
- Provedor de pagamento e de e-mail.
- Onde hospedar.
