# Pesquisa de ordem — dados, APIs, concorrência e sistemas distribuídos

Proposta editorial para o Engineering Compass. Revisão: **2026-11-16**. Base: catálogo **2.1**, 22 tópicos existentes de quatro domínios. Este documento não altera o catálogo, os milestones, as competências nem o banco.

## Como interpretar a ordem

As fontes sustentam conceitos, riscos e exemplos de progressão; **não validam esta ordem específica** nem uma duração de estudo. A sequência abaixo é uma inferência editorial para backend, não um currículo universal.

- **Mínimo para começar** é conhecimento suficiente para compreender o início do tópico. Quando indicamos um subconjunto de outro tópico, não se exige concluir todo o checklist ou dominar todas as suas competências.
- **Antes de aprofundar/aplicar** identifica uma conexão útil para trechos avançados ou cenários reais; não bloqueia leitura nem exercícios introdutórios.
- Os números são posições **dentro da trilha**, sem equivalência entre trilhas e sem semanas previstas. Tópicos na mesma posição são alternativas de continuação.
- Os requisitos descrevem conhecimentos. Um checkbox de estudo não comprova capacidade prática. O roadmap pode avisar sobre uma base ausente e permitir continuar; não deve impor bloqueio de acesso.

## Quatro trilhas, com pontos de encontro

1. **Dados:** modelagem e SQL em paralelo → transações básicas → ramificações de consultas, concorrência de banco e evolução de dados.
2. **HTTP/APIs:** HTTP básico e transporte em paralelo → contratos e comportamento do navegador → resiliência ou protocolos de streaming conforme a necessidade.
3. **Concorrência local:** ciclo de vida de tarefas → sincronização; limitação de trabalho começa com tarefas simples e aprofunda depois.
4. **Distribuídos:** falhas remotas → idempotência/consistência e filas em paralelo → workflows confiáveis → custos de coordenação.

**Primeiro encontro útil:** uma API pequena une a trilha de linguagem escolhida, `topic.http-basics`, o início de `topic.api-contracts`, `topic.relational-modeling` e `topic.sql-queries`. Não depende de estudar filas, cache distribuído, árvores, SQL avançado ou isolamento serializável. Validação de entradas, consultas parametrizadas e checagem de autorização acompanham a primeira implementação, não ficam para uma etapa final de segurança.

## Ordem proposta para todos os tópicos atribuídos

### Dados — `domain.databases-sql`

| Posição | Tópico existente | Mínimo para começar | Antes de aprofundar/aplicar; paralelismo |
| --- | --- | --- | --- |
| D1a | `topic.relational-modeling` — Relational modeling and constraints | Nenhum tópico concluído; compreensão de exemplos de entidades e dados. | Começa junto de SQL. Chaves e cardinalidade entram cedo; normalização e ações referenciais são revisitadas quando surgem atualizações reais. [S1] |
| D1b | `topic.sql-queries` — SQL queries, joins and aggregation | Noções de tabela, coluna e chave do **início** de `topic.relational-modeling`. | `SELECT` e escrita simples antes de joins/agregação; consultas parametrizadas já na primeira integração com código. Não exige aprender Go/TS/Python antes de usar SQL diretamente. [S1] |
| D2 | `topic.transactions` — Database transactions and isolation | Escritas e leitura básica de `topic.sql-queries`; invariantes simples de `topic.relational-modeling`. | Começar por atomicidade, escopo, commit/rollback e testes de falha. Anomalias e níveis de isolamento vêm depois, em paralelo com a introdução de concorrência. Não exigir MVCC completo para usar uma transação. [S1, S2] |
| D3a | `topic.query-performance` — Indexes, query plans and pagination | Filtros, ordenação e joins de `topic.sql-queries`; tabelas com volume suficiente para observar diferenças. | Índices e planos básicos não dependem de SQL avançado. Complexidade de `topic.collections` ajuda a raciocinar, sem exigir todos os seus subtópicos. Paginação conversa com `topic.api-contracts`; medir com `topic.performance-measurement` evita otimização especulativa. |
| D3b | `topic.advanced-sql` — Advanced SQL and read models | Joins/agregação de `topic.sql-queries`. | CTEs, subqueries e janelas podem ser estudados antes de tuning. A parte de read models/desnormalização pede modelagem e problema de leitura observado; `topic.query-performance` é recomendação para essa decisão, não para todas as janelas. [S1] |
| D3c | `topic.database-concurrency` — Database locks, MVCC and pools | Para locks/MVCC: atomicidade e introdução de isolamento de `topic.transactions`. Para pools: um serviço que acessa o banco, sem exigir isolamento avançado. | Pools e seus limites podem acompanhar a primeira integração persistente. Locks, versões e deadlocks aprofundam múltiplas sessões; os mecanismos de uma linguagem não são pré-requisito. Saturação de pool ganha contexto com `topic.task-lifecycle` e `topic.service-telemetry`. [S2] |
| D2–D4 | `topic.database-evolution` — Migrations, backfills and recovery | DDL/escritas de `topic.sql-queries` e constraints de `topic.relational-modeling`. | Migrações versionadas e restauração básica começam cedo. Backfills volumosos e mudanças sem indisponibilidade pedem transações, efeitos de locks e rollout compatível (`topic.continuous-delivery`). Não adiar toda a migração até conhecer todo o banco. |
| D3d | `topic.storage-choice` — Storage engines and Redis trade-offs | Modelo relacional e operações básicas de `topic.sql-queries`, para haver uma referência concreta de comparação. | Estudar famílias de armazenamento por problema. Cache aplicado requer vida útil/invalidação e falhas; comparar custos com `topic.query-performance`/`topic.scaling` é recomendável. O subconjunto de vetores se aproxima de `topic.retrieval`, sem tornar IA requisito para Redis ou bancos documentais. |

### HTTP e APIs — `domain.networking-http-apis`

| Posição | Tópico existente | Mínimo para começar | Antes de aprofundar/aplicar; paralelismo |
| --- | --- | --- | --- |
| H1a | `topic.http-basics` — HTTP requests, responses and network foundations | Nenhum tópico técnico concluído para ler requisições e respostas. Para implementar: funções e erros básicos na linguagem escolhida. | URLs, métodos, status, headers e corpo antes de contratos sofisticados. Pode avançar ao lado de SQL, Git e terminal. [S3] |
| H1b | `topic.network-transport` — DNS, TCP, sockets and TLS | Noções de cliente/servidor; podem ser introduzidas junto de `topic.http-basics`. | Diagnóstico e conexão segura aprofundam depois, junto de `topic.processes`/`topic.cloud-networking`. Não exigir implementar sockets/TLS para começar uma API HTTP. [S3] |
| H2a | `topic.api-contracts` — API contracts, pagination and evolution | Mensagens, métodos, status e representações de `topic.http-basics`. | Validação e erros junto de `topic.input-security`. Filtros/paginação persistentes se encontram com ordenação SQL; versionamento e compatibilidade ganham contexto em `topic.system-evolution`. Não exige completar transações ou índices para desenhar o primeiro contrato. [S3] |
| H2b | `topic.browser-http` — Cookies, CORS and HTTP caching | Headers, URLs e respostas de `topic.http-basics`. | Origem e cliente web podem ser introduzidos aqui; `topic.web-interface` é complementar, não um curso de frontend obrigatório. Cookies/sessões se conectam a `topic.access-control`; cache exige distinguir segurança, freshness e validação. |
| H3 | `topic.api-resilience` — Rate limits, idempotency and webhooks | Contratos e falhas HTTP de `topic.api-contracts`/`topic.http-basics`; noções de chamada remota. | Timeouts e retries junto de `topic.remote-failures`. Para idempotência persistente: atomicidade/constraints, **não** todas as anomalias de isolamento. Para webhooks reais: verificação de assinatura e proteção de replay, em conjunto com segurança. [S3, S6] |
| H3, ramificação | `topic.api-streaming` — WebSockets and RPC trade-offs | Contrato request/response, conexões e erros (`topic.http-basics`, início de `topic.network-transport`, `topic.api-contracts`). | Fluxos assíncronos e cancelamento da linguagem escolhida/`topic.task-lifecycle` antes de implementar streams robustos. Reconexão se apoia em `topic.remote-failures`. Não exige estudar filas, sagas ou todos os sistemas distribuídos antes de experimentar streaming. |

### Concorrência local — `domain.concurrency`

| Posição | Tópico existente | Mínimo para começar | Antes de aprofundar/aplicar; paralelismo |
| --- | --- | --- | --- |
| C1 | `topic.task-lifecycle` — Concurrent tasks and cancellation | Funções/erros e noções de referências/estado (`topic.problem-solving`, início de `topic.memory`); introdução das primitivas assíncronas do runtime escolhido. | Tarefas, ownership, espera e cancelamento antes de execução paralela sem limites. Introdução pode acompanhar `topic.node-async` ou a parte de goroutines de `topic.go-concurrency`; não criar pré-requisito circular entre eles. [S4] |
| C2a | `topic.synchronization` — Races, locks and deadlocks | Estado compartilhado e interleaving de `topic.task-lifecycle`. | Distinguir corrida de dados de conflito lógico. Mutexes/atômicos são técnicas conforme runtime, não obrigação de usar memória compartilhada em Node. Integração com banco se estuda em `topic.database-concurrency`, que trata outro nível de coordenação. [S4] |
| C2b–C3 | `topic.bounded-work` — Bounded concurrency and concurrency testing | Iniciar/aguardar/cancelar tarefas de `topic.task-lifecycle`. | Limites simples de concorrência podem começar em paralelo com sincronização. Testes de race e scheduling controlado pedem os invariantes de `topic.synchronization` e o início de `topic.test-isolation`; integrar erro, backpressure e capacidade antes de carga real. [S4, S7] |

### Sistemas distribuídos e mensageria — `domain.distributed-systems-messaging`

| Posição | Tópico existente | Mínimo para começar | Antes de aprofundar/aplicar; paralelismo |
| --- | --- | --- | --- |
| S1 | `topic.remote-failures` — Remote failures, deadlines and retries | Uma chamada entre processos com sucesso/erro; noções iniciais de `topic.http-basics`/transporte e erros do runtime. | Começar quando surgirem clientes HTTP/SDKs, sem esperar microserviços. Timeouts são úteis desde a primeira integração; retry requer entender efeitos repetidos antes de habilitá-lo. Cancelamento aprofunda com `topic.task-lifecycle`. [S6] |
| S2a | `topic.consistency` — Idempotency, consistency and ordering | Falhas ambíguas de `topic.remote-failures`; estado e invariantes simples. | A parte de deduplicação persistente requer constraints e atomicidade de `topic.relational-modeling`/`topic.transactions`. Ordenação e entrega podem ser aprendidas junto de filas. Não impor consenso formal ou algoritmos de replicação como entrada. [S5, S6, S7] |
| S2b | `topic.queues` — Queues, consumers and dead letters | Funções/erros e troca de mensagens entre processos; noção de conexão do início de `topic.network-transport`. | Confirmar entrega, reentrega e idempotência junto de `topic.consistency`; retries limitados junto de `topic.remote-failures`. Primeiro produtor/consumidor simples não exige concluir toda a teoria de consistência; operação confiável exige tratar duplicação e falhas. [S7] |
| S3 | `topic.distributed-workflows` — Outbox, sagas and overload protection | Falhas remotas, entrega/idempotência e início de filas (`topic.remote-failures`, partes de `topic.consistency` e `topic.queues`). | **Outbox:** transação local + banco + publicação. **Sagas:** invariantes e compensação. **Backpressure/bulkheads:** capacidade e `topic.bounded-work`. Esses subconjuntos têm entradas distintas; não fazer o tópico inteiro depender de todos para começar. [S6, S7, S8] |
| S4, por necessidade | `topic.distributed-tradeoffs` — Distributed coordination and architectural costs | Falhas, consistência e modelo simples de múltiplos componentes (`topic.remote-failures`, `topic.consistency`). | CQRS/event sourcing: experiência de persistência e entrega; leases/fencing: concorrência e falhas. `topic.distributed-workflows` e `topic.service-boundaries` são boas preparações para avaliação completa, mas detectar um ponto único de falha pode começar cedo. Avaliar rejeitar complexidade é resultado válido. [S5, S8] |

## Linguagens: caminhos alternativos, não três barreiras

Para uma API persistente, escolher **uma** rota de entrada:

- Go: base de `topic.go-modeling` + erros básicos de `topic.go-errors` → início de `topic.go-services` junto de HTTP/SQL.
- TypeScript/Node: base de `topic.typescript-contracts` + `topic.node-async` → início de `topic.node-services` junto de HTTP/SQL.
- Python: base de `topic.python-basics` → início de `topic.python-services` junto de HTTP/SQL.

Nenhuma dessas rotas exige concluir todo o tópico de serviços para aprender HTTP ou SQL. A integração com persistência pode começar depois dos subconjuntos de SQL necessários. Python de apoio à IA e linguagens não escolhidas não devem bloquear o backend na stack principal. O produto é implementado em Next.js; isso não define automaticamente a linguagem da carreira do usuário.

## Conexões que precisam de atenção na consolidação

1. **Sem ciclo serviços ↔ HTTP/SQL:** serviços usa os fundamentos de HTTP/SQL; a compreensão inicial de HTTP/SQL não exige um serviço completo.
2. **Sem ciclo transações ↔ concorrência:** commit/rollback e atomicidade bastam para começar; MVCC/anomalias aprofundam em seguida. Sincronização de memória e locks de banco são relacionados, mas não o mesmo pré-requisito.
3. **Sem ciclo filas ↔ consistência:** introduzir produtor/consumidor e reentrega, depois explicitar deduplicação; podem aparecer como estudo conjunto.
4. **Sem ciclo concorrência da linguagem ↔ C1:** primitivas do runtime são introdução conjunta; não exigir tópico inteiro de Go/generics antes de estudar tarefas.
5. **Migração cedo, tuning depois:** a preocupação real com dev/prod diferentes justifica migração e validação básica no primeiro backend persistente. Restauração deve ser praticada antes de depender de dados importantes; migrações volumosas sem indisponibilidade são aprofundamento.
6. **Segurança não fica atrás de “todo backend”:** validação/queries parametrizadas acompanham a primeira API. A primeira funcionalidade protegida requer autenticação e autorização adequadas; não é preciso terminar todo o domínio de segurança para começar a entender API pública de exemplo.
7. **Não fazer milestones virarem pré-requisitos:** `topic.transactions` continua associado ao milestone existente; isso não impede estudar sua atomicidade básica antes. Preparação para um tópico e conclusão de um milestone são conceitos diferentes.

## Fontes e o que elas de fato sustentam

Fontes consultadas em 2026-11-16. Os nomes S1–S8 são referências internas deste documento. Resumos abaixo são paráfrases, não reprodução de capítulos.

| Fonte primária | Evidência observada | Inferência editorial adotada / limite |
| --- | --- | --- |
| **S1 — [PostgreSQL: Tutorial](https://www.postgresql.org/docs/current/tutorial.html)** | O tutorial apresenta tabelas, escrita, consultas, joins e agregação; depois introduz transações e janelas. Não pressupõe experiência de programação ou Unix. | SQL pode começar independentemente da linguagem; transações básicas vêm após escrita. A tabela de conteúdo não obriga completar toda normalização antes de executar SELECT. |
| **S2 — [PostgreSQL: Concurrency Control](https://www.postgresql.org/docs/current/mvcc.html)** | Separa isolamento, locks explícitos, deadlocks e tratamento de falhas de serialização, orientados à integridade entre sessões concorrentes. | Separar entrada em atomicidade da investigação de MVCC/locks. Não usar todo o capítulo como barreira para uma API inicial. |
| **S3 — [IETF: RFC 9110, HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html)** | Define mensagens, recursos, métodos, códigos e propriedades como idempotência. | Semântica HTTP vem antes de contratos e retries de APIs; a RFC não prescreve design de produto, roadmap nem implementar TCP/TLS como pré-requisito. |
| **S4 — [Go: Pipelines and cancellation](https://go.dev/blog/pipelines)** | Parte de pipeline simples, depois fan-out/fan-in, cancelamento e paralelismo limitado; mostra riscos de goroutines bloqueadas. | Evoluir de ciclo de vida para limites e controle de falhas. O exemplo em Go não torna Go obrigatório para aprender os conceitos. |
| **S5 — [MIT 6.5840: Schedule, Spring 2026](https://pdos.csail.mit.edu/6.824/schedule.html)** | Começa por MapReduce/RPC/threads; chega a fault tolerance, consistência, transações distribuídas e outros sistemas. | Comunicação e concorrência fornecem contexto para consistência/coordenação. O curso usa uma progressão própria; não exigimos todos os seus papers, labs ou Raft para backend aplicado. |
| **S6 — [AWS Builders' Library: Timeouts, retries, and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)** | Explica falhas parciais, consumo de recursos durante espera, efeitos repetidos e amplificação de carga por retries. | Timeouts aparecem cedo em integrações; retry vem associado a segurança de repetição e limites. Recomendações operacionais da Amazon precisam de contexto, não de cópia literal. |
| **S7 — [RabbitMQ: Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms)** | Distingue confirmação de publicação e confirmação de consumo; aborda perda de conexão, reentrega e limites por prefetch. | Filas podem começar em exemplos pequenos; operação confiável reúne entrega, duplicação e capacidade. Garantias específicas de um broker não são universais. |
| **S8 — [AWS Prescriptive Guidance: Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)** | Motiva o problema de escrita dupla, combina mudança de dados e evento numa transação local e alerta sobre duplicados/consumidores idempotentes. | Outbox deve vir depois do entendimento de transação local, entrega e duplicação. Não alegamos que o padrão elimine toda inconsistência ou forneça “exactly once” ponta a ponta. |

## Decisão proposta

Usar estas quatro trilhas como **ordenação parcial**, com pontos de encontro para implementação, e indicar dependências por subconjunto quando necessário. Para apresentação inicial, priorizar SQL/modelagem e HTTP em paralelo, conectar a linguagem escolhida e levar transações básicas, testes e segurança para perto da primeira API persistente. Distribuídos começa com falhas reais de chamadas remotas; coordenação avançada é aprofundamento por necessidade.

A ordem é revisável. O principal ponto a decidir antes de implementar é a representação de dependências parciais: uma seta “requer tópico completo” seria enganosa em vários dos 22 tópicos. Avisos de preparação com subtópicos específicos são mais fiéis ao catálogo atual.
