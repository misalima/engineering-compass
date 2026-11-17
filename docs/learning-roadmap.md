# Roadmap de estudos — proposta de ordem e trilhas paralelas

**Status:** pesquisa consolidada; primeira página implementada em `/roadmap` em 2026-11-17. **Pesquisa:** 2026-11-16. **Base atual:** catálogo v2.2, 92 tópicos, 24 domínios e 489 subtópicos. A pesquisa inicial usou v2.1; a extensão AWS está documentada em [AWS study path](research/aws-study-path.md).

## Decisão principal

Organizar o roadmap como uma **ordem parcial em oito trilhas**, com ramificações por linguagem e pontos de encontro. Não há uma fila única de 92 tópicos. A pessoa pode aprender linguagem, Git, testes e HTTP em paralelo; depois combinar essas bases numa API persistente. O momento de entrar num tópico depende da parte que será estudada e do problema atual.

A ordem é uma decisão editorial do Compass, informada pelas fontes primárias nos quatro pareceres. Manuais, frameworks e cursos não endossam esta sequência completa nem os milestones profissionais. Número de capítulos, popularidade de tecnologia e senioridade de um milestone não são usados como prova de pré-requisito.

Este documento define a proposta de aprendizagem. O [roadmap existente](roadmap.md) continua sendo o plano de implementação do produto. A pesquisa original não alterou catálogo, competências, requisitos de milestones ou banco. A implementação posterior da página é descrita na [especificação de interface](learning-roadmap-ux.md#implementação--2026-11-17).

## Pesquisa por área

Três subagentes pesquisaram áreas em paralelo; a consolidação e a quarta área ficaram com o agente principal. Todos usaram os códigos reais do catálogo e distinguiram evidência da fonte de inferência editorial.

| Parecer | Cobertura | Conteúdo |
| --- | --- | --- |
| [Fundamentos, linguagens e práticas](research/roadmap-foundations.md) | 27 tópicos / 8 domínios | Programação, estruturas, Go, TS/Node, Python, Git, design e testes |
| [Dados, APIs, concorrência e distribuídos](research/roadmap-backend.md) | 22 tópicos / 4 domínios | Sequências locais e encontros HTTP–SQL–linguagem |
| [Arquitetura, segurança e operação](research/roadmap-operations.md) | 23 tópicos / 6 domínios | Entrega, observabilidade, performance e evolução |
| [Ambiente, contexto profissional, frontend e IA](research/roadmap-context-and-ai.md) | 20 tópicos / 6 domínios | Terminal, produto/autonomia, integração de IA e literacia frontend |

As tabelas dos pareceres detalham **base mínima, recomendações, entrada parcial e fontes para cada um dos 92 tópicos**. As tabelas abaixo consolidam a posição de cada tópico numa única visão. Em divergências de interpretação, valem os princípios e decisões explícitas desta consolidação; os pareceres preservam a justificativa da pesquisa.

## O que significa uma relação entre tópicos

| Relação | Significado | Exemplo |
| --- | --- | --- |
| Base mínima | Conhecimento necessário para aproveitar uma parte específica; pode vir de experiência anterior. | Funções e loops antes de estudar busca em coleções. Não exige toda a recursão. |
| Recomendado antes | Reduz atrito ou melhora julgamento, sem ser condição para começar. | Medição de queries ajuda a escolher uma estratégia de armazenamento. |
| Pode acompanhar | Aprende-se junto, por bases compartilhadas ou aplicação complementar. | Isolamento de testes e boundaries; SQL e HTTP. Não gera aresta obrigatória em ambos os sentidos. |
| Condicional | Só se aplica à técnica ou superfície escolhida. | SQL para persistência em `topic.go-services`; não para seu primeiro handler. |
| Alternativa | Uma opção satisfaz a base; não é preciso cumprir todas. | Go **ou** TS/Node **ou** Python como linguagem principal. |

**Nenhuma dessas relações bloqueia acesso ao conteúdo.** Base mínima não significa “100% do tópico anterior estudado” nem “todas as competências anteriores independentes”. Marcar estudo sugere contato com a base; não prova entendimento ou capacidade. A futura página pode dizer “base estudada” e “vale revisar”, mas não deduzir “você domina isso”. Experiência prévia pode justificar avançar sem fabricar registros.

## Oito trilhas e como ler as posições

As letras identificam agrupamentos de visualização; não fases que precisam ser concluídas em ordem A → H. Os números ordenam apenas a sequência local indicada. Letras finais iguais ou diferentes não criam dependências entre trilhas. “Início”, “acompanha” e “retorno” prevalecem sobre qualquer leitura linear da tabela.

- **A — Programação e linguagem:** fundamentos aprendidos na linguagem escolhida; três rotas alternativas.
- **B — Ferramentas e ambiente:** Git, shell e runtime acompanham a programação.
- **C — Práticas e trabalho profissional:** requisitos, testes, design, colaboração e auxílio de IA acompanham mudanças reais.
- **D — Dados:** modelagem e SQL juntos; ramificações depois de leituras/escritas básicas.
- **E — HTTP, APIs e interface:** backend e frontend de apoio, sem tornar frontend condição de backend.
- **F — Concorrência, distribuídos e arquitetura:** três sequências locais conectadas conforme surgem estados, chamadas e decisões.
- **G — Segurança, entrega e operação:** práticas básicas cedo; profundidade operacional conforme uso/carga/risco.
- **H — IA integrada:** abre após HTTP/JSON/erros mínimos; risco, avaliação e custo acompanham a primeira integração.

Na interface futura, isso não significa sugerir oito assuntos simultâneos. Destacar um foco principal e um complementar é uma proposta de UX, ajustável; o usuário escolhe quantas trilhas quer acompanhar. Não há estimativa de semanas ou obrigação de terminar todos os tópicos antes de aplicar o que aprendeu.

### A — Programação e linguagem

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Base 1 | **Problem decomposition and control flow** — `topic.problem-solving` | Entradas, valores, fluxo e funções, junto da linguagem; recursão pode voltar depois. |
| Base 2 | **Variable scope and how data changes** — `topic.memory` | Escopo com funções; referências e cópias junto de coleções. |
| Desde Base 1 | **Errors, debugging and program execution** — `topic.debugging` | Observar execução e erros dos primeiros programas; I/O e ferramentas depois. |
| Base 2 | **Collections and complexity** — `topic.collections` | Operações antes de custos; pilhas/filas antes das travessias correspondentes. |
| Base aplicada | **Time, money and text correctness** — `topic.data-correctness` | Retomar ao trabalhar com datas, dinheiro e texto reais. |
| Base 3, ramificação | **Trees, graphs and traversal** — `topic.traversal` | Depois das coleções necessárias; grafos não bloqueiam backend. |
| Go 1 | **Go packages, types and interfaces** — `topic.go-modeling` | Módulos/pacotes, tipos e funções; interfaces quando houver contratos. |
| Go 1, acompanha | **Go testing and delivery tools** — `topic.go-tooling` | Formatter/build desde cedo; testes após uma função observável. |
| Go 2 | **Go errors and resource lifetime** — `topic.go-errors` | Retornos de erro e defer; context/cancelamento em retorno posterior. |
| Go 3 | **Go HTTP services and persistence** — `topic.go-services` | Handlers após HTTP; persistência apenas após SQL básico. |
| Go 2–4, ramificações | **Go generics and concurrency** — `topic.go-concurrency` | Generics e goroutines têm entradas distintas; não dependem um do outro. |
| TS 1 | **TypeScript types and runtime validation** — `topic.typescript-contracts` | Base JavaScript explícita; tipos simples antes dos recursos avançados. |
| Node 1, acompanha | **Node.js dependencies and runtime diagnosis** — `topic.node-dependencies` | Semver/lockfiles no início; diagnóstico de memória mais tarde. |
| Node 2 | **Node.js asynchronous execution** — `topic.node-async` | Promises, await e erros antes de I/O assíncrono confiável. |
| Node 3 | **Node.js modules and API delivery** — `topic.node-services` | Módulos cedo; endpoints após HTTP e bases assíncronas. |
| Python 1 | **Python collections, functions and modules** — `topic.python-basics` | Fundamentos concretos na linguagem; funções, coleções e módulos. |
| Python 1–3 | **Python environments, testing and APIs** — `topic.python-services` | Venv cedo; testes com funções; APIs/clientes após HTTP. |
| Python 2, ramificação | **Python data processing and AI integration** — `topic.python-data` | Arquivos e iteradores antes de integrações de dados/IA. |

### B — Ferramentas e ambiente

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Ambiente 1 | **Terminal, paths and shell pipelines** — `topic.shell` | Começa com a linguagem e os arquivos do primeiro programa. |
| Git 1 | **Git commits, branches and pull requests** — `topic.git-changes` | Commits e proteção de segredos desde as primeiras mudanças. |
| Ambiente 2 | **Processes, configuration and logs** — `topic.processes` | Configuração/logs ao executar programas; portas/SSH com serviços. |
| Git 2 | **Git collaboration and safe recovery** — `topic.git-collaboration` | Branches, merge e conflitos a partir de histórico e mudanças reais. |
| Ambiente 3 | **Runtime diagnosis and service lifecycle** — `topic.runtime-operations` | Sinais e ciclo de serviço; scripts/diagnóstico em retornos. |
| Git 3, com antecipações | **Git investigation and release workflow** — `topic.git-release` | Tags/stash podem vir cedo; bisect pede reprodução verificável. |

### C — Práticas e trabalho profissional

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Desde o início | **Problem framing and acceptance criteria** — `topic.requirements` | Problema, regras e critérios observáveis antes/junto da implementação. |
| Desde o início | **Collaboration, planning and asking for help** — `topic.collaboration` | Pedir ajuda e comunicar dúvidas; revisão ao criar mudanças. |
| Com primeiras funções | **Cohesion, coupling and clear contracts** — `topic.cohesion` | Nomes e responsabilidades antes de camadas e padrões. |
| Com primeiras funções | **Behavior tests and regression coverage** — `topic.test-behavior` | Assertions e casos de borda; regressões junto de debugging. |
| Ao usar assistência | **Bounded AI assistance and change review** — `topic.ai-assisted-work` | Revisar, verificar e proteger credenciais; não depende da trilha H. |
| Com primeiras tarefas | **Scope, risk and business trade-offs** — `topic.scope-tradeoffs` | Recortes pequenos e riscos após entender o problema. |
| Design 2 | **Dependency inversion and testable boundaries** — `topic.boundaries` | Contratos e um efeito externo; acompanha isolamento de testes. |
| Testes 2 | **Test isolation and determinism** — `topic.test-isolation` | Tempo, aleatoriedade e I/O quando surgirem dependências. |
| Design 2–3 | **Refactoring and abstraction trade-offs** — `topic.refactoring` | Código compreendido e verificações antes de mudar estrutura. |
| Testes 2–3 | **Database, API and failure-path tests** — `topic.test-integration` | Apenas a base da integração testada: API, banco, auth ou rollback. |
| Com uma entrega pequena | **Feature ownership and technical decisions** — `topic.feature-ownership` | Escopo, riscos e acompanhamento; ampliar autonomia com experiência. |
| Desde decisões pequenas | **Technical communication, mentoring and judgment** — `topic.technical-communication` | Explicações/ADRs cedo; RFCs e mentoria ao haver contexto. |
| Retorno com mudanças maiores | **AI-assisted debugging and architectural judgment** — `topic.ai-assisted-judgment` | Diagnóstico independente; dependências e riscos conforme a mudança. |

### D — Dados

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Dados 1a | **Relational modeling and constraints** — `topic.relational-modeling` | Tabelas, entidades, chaves e invariantes; junto de SQL. |
| Dados 1b | **SQL queries, joins and aggregation** — `topic.sql-queries` | Leitura/escrita simples antes de joins e agregação; não exige uma linguagem. |
| Dados 2 | **Database transactions and isolation** — `topic.transactions` | Atomicidade e rollback após escritas; isolamento avançado depois. |
| Dados 2–4 | **Migrations, backfills and recovery** — `topic.database-evolution` | Migrações/restore básico cedo; backfills e coexistência em retorno. |
| Dados 3a | **Indexes, query plans and pagination** — `topic.query-performance` | Filtros/joins e dados observáveis antes de índices e planos. |
| Dados 3b | **Advanced SQL and read models** — `topic.advanced-sql` | Joins/agregação antes de CTEs/janelas; read models têm contexto próprio. |
| Dados 3c | **Database locks, MVCC and pools** — `topic.database-concurrency` | Atomicidade/isolamento antes de locks/MVCC; pools e limites com o primeiro serviço que usa banco. |
| Dados 3d | **Storage engines and Redis trade-offs** — `topic.storage-choice` | Uma referência relacional para comparar alternativas por problema. |

### E — HTTP, APIs e interface

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| HTTP 1a | **HTTP requests, responses and network foundations** — `topic.http-basics` | Request/response, métodos, status e headers; em paralelo a SQL. |
| HTTP 1b | **DNS, TCP, sockets and TLS** — `topic.network-transport` | DNS/TCP/TLS junto do modelo cliente/servidor; aprofundar no diagnóstico. |
| Web 1, apoio | **Accessible web interfaces and forms** — `topic.web-interface` | HTML/CSS podem começar cedo; eventos e formulários pedem base JS. |
| HTTP 2a | **API contracts, pagination and evolution** — `topic.api-contracts` | Contratos e erros após mensagens HTTP; paginação persistente com SQL. |
| HTTP 2b | **Cookies, CORS and HTTP caching** — `topic.browser-http` | Cookies/origens/cache após headers e URLs; não exige frontend completo. |
| Web 2, apoio | **Client state, API access and rendering** — `topic.frontend-data` | Estado/fetch após interface simples e JS; sessão/isolamento depois. |
| HTTP 3a | **Rate limits, idempotency and webhooks** — `topic.api-resilience` | Falhas e contratos antes de retries, idempotência e webhooks. |
| HTTP 3b, ramificação | **WebSockets and RPC trade-offs** — `topic.api-streaming` | Conexões/contratos; async e cancelamento para streams confiáveis. |

### F — Concorrência, distribuídos e arquitetura

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Concorrência 1 | **Concurrent tasks and cancellation** — `topic.task-lifecycle` | Funções/estado e primitivas do runtime, introduzidos conjuntamente. |
| Concorrência 2a | **Races, locks and deadlocks** — `topic.synchronization` | Interleaving e estado compartilhado antes de locks/atomics. |
| Concorrência 2b | **Bounded concurrency and concurrency testing** — `topic.bounded-work` | Ciclo de tarefas antes de pools/limites; erros e deadlines acompanham. |
| Distribuídos 1 | **Remote failures, deadlines and retries** — `topic.remote-failures` | Primeira chamada remota já dá contexto a timeouts e falhas parciais. |
| Distribuídos 2a | **Idempotency, consistency and ordering** — `topic.consistency` | Falhas ambíguas antes de deduplicação/ordenação; atomicidade quando persistente. |
| Distribuídos 2b | **Queues, consumers and dead letters** — `topic.queues` | Mensagens simples primeiro; reentrega/idempotência junto de consistência. |
| Distribuídos 3 | **Outbox, sagas and overload protection** — `topic.distributed-workflows` | Outbox: transação + entrega; sagas e overload têm bases próprias. |
| Distribuídos 4 | **Distributed coordination and architectural costs** — `topic.distributed-tradeoffs` | Coordenação e custos por necessidade; não é etapa obrigatória de toda API. |
| Arquitetura 1, cedo | **Architecture requirements and constraints** — `topic.architecture-requirements` | Fluxos e restrições junto de requisitos de produto. |
| Arquitetura 2 | **Modular architecture and dependency direction** — `topic.modular-architecture` | Coesão e direção de dependências em um serviço simples. |
| Arquitetura 3a | **Service boundaries and architecture decisions** — `topic.service-boundaries` | Módulos e comunicação remota antes de decidir distribuir. |
| Arquitetura 3b | **Scaling, caching and replication** — `topic.scaling` | Estado e um serviço; medir limites antes de introduzir infraestrutura. |
| Arquitetura 3c | **Failure analysis, capacity and cost** — `topic.resilient-design` | Fluxos, dependências e falhas; capacidade/particionamento depois. |

### G — Segurança, entrega e operação

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| Segurança 1, cedo | **Input validation, injection and safe failure** — `topic.input-security` | Segredos/entradas desde os primeiros programas; SQL seguro ao integrar dados. |
| Segurança 2 | **Authentication, sessions and authorization** — `topic.access-control` | Antes de expor recursos privados; não exige primeiro OAuth completo. |
| Segurança 3a, por superfície | **Browser, server-request and upload security** — `topic.web-security` | XSS, CSRF, SSRF e uploads têm bases e entradas diferentes. |
| Segurança 3b | **Identity providers and credential lifecycle** — `topic.identity-providers` | Sessão, redirects/cookies e TLS antes de OAuth/OIDC. |
| Segurança 1–3, por superfície | **Tenant isolation, privacy and encryption** — `topic.data-security` | Classificação/minimização desde os primeiros dados; isolamento após autorização; criptografia/retenção por superfície. |
| Segurança 1–4 | **Supply chain, threat modeling and incident response** — `topic.security-operations` | Dependências e ameaças cedo; auditoria e resposta em retornos. |
| Entrega 1 | **CI, deployments and rollback** — `topic.continuous-delivery` | Build/teste/configuração; CI pode começar antes de Docker ou microserviços. |
| Entrega 1, opção de ambiente | **Containers and local environments** — `topic.containers` | Processos/arquivos/portas; pode acompanhar o serviço, não bloqueia deploy. |
| Entrega 2a | **Cloud networking and access with AWS** — `topic.cloud-networking` | DNS/TLS e acesso seguro acompanham a exposição real. |
| Entrega 2b | **Infrastructure as code and safe rollout** — `topic.infrastructure-changes` | Reproduzir configuração conhecida; rollout gradual conforme risco. |
| Observação 1, cedo | **Structured logs and request correlation** — `topic.structured-logs` | Primeiros programas/requests; segredos e redaction na primeira emissão. |
| Observação 2a | **Service objectives, health and degradation** — `topic.service-objectives` | Objetivos do usuário e indicador simples; sem exigir tracing completo. |
| Observação 2b | **Metrics, traces and operational dashboards** — `topic.service-telemetry` | Métricas/traces ligados a operações reais; junto de objetivos. |
| Observação 3 | **Incident diagnosis and recovery** — `topic.incident-response` | Diagnóstico, impacto e recuperação; estudos de caso podem começar antes. |
| Performance 1 | **Performance baselines and profiling** — `topic.performance-measurement` | Programa/carga e baseline; não depende de plataforma distribuída. |
| Performance 2 | **Query, cache and throughput improvements** — `topic.performance-improvements` | Medição antes de intervenção; só a base da técnica escolhida. |
| Evolução 1, cedo | **Code comprehension and incremental maintenance** — `topic.safe-maintenance` | Entender comportamento, revisar diff e verificar pequenas mudanças. |
| Evolução 2 | **Compatibility, data migration and technical debt** — `topic.system-evolution` | Impacto/compatibilidade; API, banco ou deploy conforme a superfície. |

### H — IA integrada

| Posição local | Tópico existente | Primeira passagem / retorno |
| --- | --- | --- |
| IA 1a, acompanha | **AI privacy, risk and human oversight** — `topic.responsible-ai` | Dados/revisão antes da primeira chamada; aprofundar continuamente. |
| IA 1b | **Model APIs and structured responses** — `topic.model-integration` | HTTP/JSON/erros e uma linguagem; sem exigir SQL, Python ou agentes. |
| IA 1c, acompanha | **AI evaluation and error analysis** — `topic.ai-evaluation` | Casos/critérios desde o início; comparação e juízes depois. |
| IA 1d, acompanha | **Prompt context, cost and model observability** — `topic.model-operations` | Custo, tokens e limites com as primeiras chamadas; telemetria aprofunda depois. |
| IA 2a | **Tool calling, state and prompt versions** — `topic.tool-use` | Schema/validação e autorização antes de executar ferramentas. |
| IA 2b, paralelo a tools | **Embeddings, search and RAG** — `topic.retrieval` | Busca/coleções; integrar contexto e medir retrieval antes de RAG mais complexo. |
| IA 3a | **Bounded agents and safe tool execution** — `topic.bounded-agents` | Ferramentas verificadas, limites e casos de falha; RAG não é obrigatório. |
| IA 3b | **Model routing, caching and Python integration** — `topic.ai-routing` | Baseline de qualidade/custo antes de routing/cache; Python só onde utilizado. |

## Pontos de encontro que orientam a sequência

| Situação | Base a combinar | O que não precisa esperar |
| --- | --- | --- |
| Primeiro programa | Entrada/saída e fluxo na linguagem escolhida + editor/arquivos. Git, shell, debugging e comunicação acompanham. | Recursão completa, grafos, arquitetura ou outra linguagem. |
| Primeiro teste | Uma função/regra observável + assertions na ferramenta da linguagem. | Uma API completa ou todo o tópico de tooling. O [tutorial Go introduz testes dentro do primeiro módulo](https://go.dev/doc/tutorial/add-a-test). |
| Primeira API sem persistência | Funções/erros na linguagem escolhida + request/response de `topic.http-basics` + contrato/validação introdutórios. | SQL, transações, containers ou concluir TCP/TLS internamente. |
| Primeira API persistente | API inicial + tabelas/constraints + leituras/escritas SQL parametrizadas. Atomicidade/rollback entram quando uma regra requer coordenar várias escritas. | Janelas SQL, tuning profundo, todas as anomalias de isolamento ou MVCC completo. O [tutorial PostgreSQL](https://www.postgresql.org/docs/current/tutorial.html) fornece uma progressão de dados/queries para transações. |
| Primeiro recurso privado | HTTP + identidade/autorização e verificação de propriedade apropriadas àquele recurso. | Todos os riscos web, federação de identidade ou domínio inteiro de segurança. Segurança acompanha o desenvolvimento, como orientam os [princípios OWASP](https://devguide.owasp.org/en/02-foundations/03-security-principles/). |
| Primeiro deploy | Build/testes executáveis, configuração/segredos, processo, exposição e verificação de funcionamento/recuperação compatíveis com a plataforma. | Docker obrigatório, Kubernetes, filas ou sistemas distribuídos completos. |
| Primeira otimização aplicada | Um comportamento/carga mensurável, baseline e a base específica da intervenção. | Todas as técnicas de otimização, métricas distribuídas ou filas. [Go Diagnostics](https://go.dev/doc/diagnostics) distingue ferramentas por tipo de investigação. |
| Primeira integração de modelo | Cliente HTTP/SDK e JSON numa linguagem; erros, segredos, limites de dados e revisão do resultado. Casos de avaliação e custo acompanham. | Python obrigatório para a chamada, SQL, embeddings, RAG, agentes ou concluir um milestone inteiro. |
| Primeira ferramenta chamada por modelo | Integração/saída estruturada + função com contrato + validação/autorização da execução. | RAG ou loops de agentes. A documentação de [function calling](https://ai.google.dev/gemini-api/docs/function-calling) separa argumentos do modelo e execução na aplicação. |
| Primeiro RAG | Coleções/busca, preparação de dados, contexto de modelo e casos para avaliar retrieval/resposta. | Tools, agentes, backend distribuído completo ou um vector store comercial específico. [RAG envolve ingestão, transformação, indexação, retrieval e geração](https://cloud.google.com/vertex-ai/generative-ai/docs/rag-engine/rag-overview). |
| Primeiro agente com ferramentas | Ferramenta validada + estados/limites de execução + critérios de falha e revisão adequados à ação. | RAG, quando o caso não o usa; concluir toda a concorrência se o fluxo é sequencial. |
| Routing de modelos | Casos e baseline de qualidade + observações de custo/latência. Cache requer limites de dados e isolamento. | Python para a parte que não o utiliza; nenhum provedor específico de avaliação. O [fluxo de avaliação](https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview) parte de casos/métricas e compara respostas. |

São condições de **aprendizagem e aplicação da parte indicada**, não um checklist de liberação para produção. Configurações concretas dependem da aplicação. A documentação de um provedor ilustra os conceitos; não o transforma na stack obrigatória do Compass.

## Exemplo de percurso com paralelismo

Estas janelas representam contextos crescentes de aplicação, não calendários ou fronteiras de nível profissional:

1. **Começar:** fundamentos na linguagem escolhida; Git/shell; observar erros; nomes claros; critérios de aceitação; primeiro teste de função. Não abrir dez tarefas obrigatórias: escolher um foco e usar as demais como apoio.
2. **Construir uma API:** avançar HTTP/contratos e modelagem/SQL em paralelo, conectando-os quando necessário. Validação, testes, autorização da superfície e logs aparecem na própria construção. HTML/CSS são apoio opcional para visualizar/consumir a API.
3. **Executar e mudar com confiança:** CI/deploy pequeno, migração versionada, diagnóstico do processo, logs úteis, verificações de integração e mudanças compatíveis. SLO conceitual e instrumentação podem caminhar juntos. Uma plataforma gerenciada pode dispensar Docker.
4. **Especializar conforme o objetivo:** para Backend + AI, integrar um modelo depois das bases HTTP/JSON/erros, com risco, avaliação e custo desde a primeira versão. Em paralelo, aprofundar dados, concorrência, confiabilidade ou interface conforme a necessidade. IA não espera concluir todos os assuntos de produção.
5. **Aprofundar diante de restrições:** filas, workflows, coordenação, escala, RAG, agentes e routing seguem suas próprias bases. Tools e retrieval podem caminhar em paralelo; arquitetura distribuída não é o destino obrigatório de um monólito útil.

Quem já tem experiência começa no ponto pertinente. O roadmap oferece contexto para revisar lacunas, sem exigir refazer todos os checklists anteriores.

## Relação com objetivo, stack e milestones

- A stack do **produto** ser Next.js não determina a linguagem principal da carreira. Usar o perfil já existente (Go, TS/Node ou Python) e mantê-lo editável. Não inferir nova preferência a partir do código do Compass.
- Go, TS/Node e Python são alternativas de entrada em backend. As outras linguagens continuam visíveis como apoio/exploração.
- O caminho Backend + AI atual tem Python como apoio curricular. Preservar essa regra por enquanto, mas **não convertê-la em impedimento técnico para chamar modelos em Go/Node**. Alterar requisitos de milestone exigiria uma revisão separada.
- Backend sem IA pode dar menos destaque à trilha H; os tópicos continuam disponíveis. Engenharia com auxílio de IA na trilha C é diferente de construir integrações de modelos na trilha H.
- Milestones continuam compostos por competências. O roadmap orienta estudo, não altera automaticamente os estados de capacidade ou o nível declarado.
- O milestone-alvo orienta ênfase, não uma parede de acesso: pode ser útil estudar atomicidade de transações antes de concluir todas as competências de Junior, por exemplo. Não reclassificar competências silenciosamente.

## Requisitos da futura página

A [proposta de interface com duas visualizações](learning-roadmap-ux.md) detalha **Roadmap** e **Lista** na mesma página: mapa com trilhas verticais paralelas para orientação e lista recolhível para acompanhamento. Um grafo completo de 92 nós simultâneos não é necessário. As conexões relevantes aparecem ao selecionar um tópico ou expandir seu contexto. O desenho foi aprovado: Lista com acompanhamento e mapa com cards apenas de título; a primeira página está implementada em `/roadmap`.

Cada tópico deveria mostrar:

- domínio; ordem local sugerida e papel na rota atual;
- progresso dos subtópicos **estudados**, separado das competências **avaliadas**;
- uma explicação curta: “pode estudar junto de SQL” ou “antes da parte de persistência, veja queries básicas”;
- acesso à página e checklist existentes;
- recomendação principal e, quando útil, complementar de outra trilha.

A recomendação deve explicar por que o tópico foi sugerido. Para uma primeira regra determinística: considerar objetivo/stack, bases mínimas conhecidas ou estudadas, subtópicos ainda não explorados, continuidade do foco e necessidades de revisão. A ordenação local desempata opções equivalentes; não simula um currículo universal.

**Importante:** se o checklist está estudado mas faltam competências práticas, sugerir “aplicar/avaliar esta base”, em vez de apresentar novamente a mesma leitura como se nunca tivesse ocorrido. Essa mensagem não precisa criar projeto guiado nem atividade nova.

Quando a base não foi registrada, mostrar “vale revisar esta base” e permitir avançar. Não criar avaliações ou estudos fictícios para representar experiência prévia. Uma futura confirmação de familiaridade deve ser explícita e separada de autoavaliação prática; não é requisito de banco definido nesta pesquisa.

## Representação proposta para as relações

Antes de codificar um grafo, cada relação deve ter: **origem, destino, tipo, escopo, motivo e fonte/justificativa editorial**. Escopo pode identificar subtópicos existentes ou uma primeira passagem. A condição explica em qual técnica/superfície a dependência vale. Códigos de tópicos/subtópicos continuam estáveis.

Exemplos concretos:

| Origem | Destino / parte | Tipo e condição | Motivo |
| --- | --- | --- | --- |
| `topic.http-basics` — métodos/status/request/response | `topic.go-services` — `topic.go-services.http-handlers-and-routing` | Base mínima para handlers | Manipular uma requisição exige entender seu contrato básico. |
| `topic.sql-queries` — leitura/escrita parametrizada | `topic.go-services` — `topic.go-services.database-queries-and-connection-handling` | Base mínima **somente se houver persistência** | Conhecer handlers não implica saber acessar o banco; SQL não bloqueia a parte HTTP. |
| `topic.node-async` — promises/erros | `topic.node-services` — entrega de API com I/O assíncrono | Base mínima da rota Node | Alternativa à rota Go/Python; não soma as três linguagens. |
| `topic.test-isolation` | `topic.boundaries` | Pode acompanhar | Compartilham funções/contratos/efeitos externos como base. Não criar duas arestas obrigatórias opostas. |
| `topic.model-integration` — chamada/contexto | `topic.ai-evaluation` — comparação de respostas | Base para executar a avaliação; não para escrever primeiros casos | Casos/critérios podem começar com requisitos, antes de haver integração completa. |

Não converter “pode acompanhar” em dependência dirigida. Para alternativas de linguagem, representar **qualquer uma das rotas pertinentes**, e não “todas”. Para dependências por técnica, não somar os mínimos de todas as técnicas em uma condição obrigatória. Se só existir uma ordenação por tópicos inteiros na primeira implementação, usar avisos explicativos em vez de afirmar requisitos que o modelo ainda não consegue expressar.

## Pontos revistos e decisões pendentes

### Resolvidos nesta proposta

- Isolamento de testes e boundaries compartilham base; não se exigem mutuamente.
- Tooling e testes da linguagem não exigem concluir um ao outro: funções observáveis iniciam testes; formatter/build começam antes.
- Primitivas do runtime e ciclo de tarefas são introduzidos conjuntamente; generics não bloqueia goroutines.
- Filas e consistência têm partes introdutórias paralelas; confiabilidade pede aprofundar entrega/deduplicação.
- Requisitos, objetivos de serviço e telemetria se refinam juntos; não criam um ciclo de conclusão obrigatória.
- Logs e higiene de segredos começam juntos; segurança operacional/incident response aprofundam depois sem uma barreira circular.
- Deploy, containers e cloud networking não formam uma cadeia universal obrigatória.
- Pesquisa/experimentação de técnicas de performance é livre; recomendar uma intervenção aplicada requer baseline e comparação.

### A explicitar antes da implementação

1. **Base JavaScript:** o [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html) recomenda JS a quem não o conhece. O catálogo não tem um tópico JS próprio. Para preservar os tópicos atuais, a proposta inicial é uma nota visível de entrada na rota TS/frontend, apoiada nos fundamentos praticados em JS. Decidir separadamente se isso merece novo tópico/subtópicos; não fingir que a lacuna está resolvida por um código existente.
2. **Tópicos compostos:** documentar entradas/retornos e dependências parciais sem dividir os tópicos nesta etapa. Exemplos: generics/concorrência, ambiente/API Python, dependências/diagnóstico Node e ferramentas/retrieval de IA.
3. **Preparação anterior:** decidir como o usuário informa familiaridade sem fabricar estudo nem declarar competência. A primeira página pode funcionar só com avisos, sem esse novo estado persistido.
4. **Detalhe visual:** testar se oito trilhas recolhíveis são claras; não pressupor que todas devem estar expandidas. Não há duração ou agenda fixada.

## Critérios de revisão e verificação

- Inventário consolidado contém os **92 códigos exatamente uma vez**, cobrindo os 24 domínios, e mantém seus títulos atuais.
- Os quatro pareceres cobrem 27 + 22 + 23 + 20 tópicos, sem lacunas entre as áreas.
- Códigos e exemplos de subtópicos foram conferidos contra o catálogo; links internos apontam aos pareceres existentes.
- Relações cíclicas aparentes foram revistas conceitualmente por entrada parcial ou paralelismo. A pesquisa não alegava validar um grafo completo. A implementação agora mantém relações explícitas em `src/roadmap/plan.ts`; testes verificam referências e ausência de ciclos nas relações direcionais cadastradas, sem tratar a ordem de apresentação como dependência obrigatória.
- A ordem das oito trilhas é de apresentação. Não é pré-requisito A → H.
- A etapa de pesquisa não alterou banco, catálogo ou avaliações. A página implementada depois reutiliza os dados existentes, sem migration ou seed novos.

A primeira implementação deriva desta proposta os dados de apresentação e relações. A lacuna de JavaScript permanece explicitada no contexto da rota TS, sem criar tópicos ou requisitos de carreira novos. O documento é revisável conforme uso; as fontes e razões ficam acessíveis para justificar cada mudança.
