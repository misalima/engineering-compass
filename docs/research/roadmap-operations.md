# Pesquisa de ordem: arquitetura, segurança e operação

Data da pesquisa: 2026-11-16. Base: catálogo v2.1 (`src/growth/catalog-v2.json`). Escopo: 23 tópicos de seis domínios. Esta é uma proposta editorial para revisão do roadmap; não altera catálogo, requisitos dos milestones, competências ou banco.

## Como interpretar a proposta

A ordem abaixo orienta o estudo; não representa uma certificação nem uma cadeia de bloqueios. “Mínimo” significa o conhecimento necessário para aproveitar uma entrada prática no assunto, inclusive adquirido fora do Compass. Não significa concluir todo o tópico anterior ou marcar todas as suas competências como independentes. Quando o assunto é composto, o mínimo pode ser apenas um subtópico.

As fontes ao final sustentam conceitos e práticas. Elas **não prescrevem esta sequência de tópicos do Compass**, seus cortes de junior/mid/strong ou o agrupamento em etapas. A ordenação e as conexões nas tabelas são inferências editoriais, explicitadas para revisão.

Um serviço simples significa um pequeno programa que já recebe uma requisição ou executa uma tarefa reproduzível, feito em **uma** linguagem escolhida. Não é necessário concluir Go, Node e Python. Não se deve transformar `topic.go-services`, `topic.node-services` e `topic.python-services` em três requisitos cumulativos. Para os primeiros estudos de segurança, logs e CI, nem o tópico completo de serviços na linguagem escolhida é necessário.

## Trilhas que caminham em paralelo

| Momento sugerido de entrada | Organização e evolução | Segurança | Entrega | Observação e desempenho |
| --- | --- | --- | --- | --- |
| Primeiros programas e mudanças | Nomear responsabilidades; ler código existente | Validar entradas; não versionar segredos; revisar dependências | Executar testes em CI | Logs úteis e tratamento de erros |
| Primeira API com dados | Contratos, restrições e limites de módulos | Autorização, queries parametrizadas e exposição de dados | Publicar um serviço pequeno e saber revertê-lo | Correlacionar requisições; verificar saúde |
| Serviço em execução | Requisitos de qualidade, arquitetura modular e evolução | Sessões/identidade, riscos web, isolamento e retenção | Configuração de rede e mudanças reproduzíveis | Métricas, traces, SLIs e SLOs, primeiras medições |
| Pressões reais de carga/falha/mudança | Limites de serviços, escala e alternativas de desenho | Threat modeling mais profundo e resposta a comprometimento | Rollout gradual e recuperação compatível | Perfis, otimizações medidas e análise de incidentes |

As linhas são pontos de entrada e revisitação, não fases que exigem concluir uma coluna para abrir outra. Logs, testes e segurança acompanham a construção desde cedo. Arquitetura não começa apenas quando se desenham microserviços. Containers são uma opção de ambiente e entrega, não um requisito universal para publicar uma aplicação.

## 1. Arquitetura e desenho de sistemas — 5 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.architecture-requirements` — requisitos e restrições | `topic.requirements`: usuários, fluxo principal e critérios observáveis; pode ser estudado junto | Começar pelos fluxos e restrições; formular metas mensuráveis com `topic.service-objectives` quando houver contexto. Depois comparar alternativas. Não esperar concluir escalabilidade | Avaliar arquitetura contra qualidades e objetivos tem mais sentido antes de escolher tecnologia ou distribuição. [S1](#s1) |
| `topic.modular-architecture` — módulos e dependências | `topic.cohesion`: responsabilidades e contratos; `topic.boundaries`: direção de dependência, em nível introdutório | Organizar um serviço único antes de discutir separação em serviços. Testes e separação de armazenamento/transporte evoluem em conjunto com `topic.test-isolation` | Dependências e propriedade dos dados podem ser entendidas em um monólito pequeno. A escolha por esse exemplo é editorial, não obrigação de uma arquitetura específica |
| `topic.service-boundaries` — limites de serviços | `topic.modular-architecture`: responsabilidades e contratos entre módulos; `topic.http-basics`: interação entre processos | Discutir razões de autonomia e custo de coordenação. `topic.remote-failures` é preparação recomendada para aprofundar comunicação remota. ADRs podem começar antes e em paralelo com `topic.technical-communication` | A decisão de distribuir deve responder a restrições e consequências; não ser o próximo passo automático de todo monólito. [S1](#s1) |
| `topic.scaling` — escala, cache e replicação | Um serviço simples; `topic.http-basics`: requisições; noção de estado em `topic.memory`. Para replicação de dados, acrescentar `topic.relational-modeling`: dados persistentes | Iniciar distinguindo instância com/sem estado. `topic.performance-measurement` e `topic.query-performance` ajudam a localizar limites antes de aumentar infraestrutura; consistência de caches/replicas pode acompanhar `topic.consistency` | Começar pelo gargalo observado evita tratar cache e réplicas como soluções universais. A profundidade de consistência depende da técnica escolhida. [S2](#s2), [S8](#s8) |
| `topic.resilient-design` — falhas, capacidade e custo | `topic.architecture-requirements`: fluxos/objetivos; `topic.remote-failures`: falha parcial e dependências, apenas essa base | Modos de falha e dependências antes de redundância. `topic.service-objectives` e medições enriquecem estimativas; particionamento/hotspots após a introdução de `topic.scaling`. Não exigir o tópico completo de escala para analisar uma falha simples | Custo, disponibilidade e capacidade são escolhas sobre objetivos e riscos. Discussão inicial de falhas não precisa esperar expertise distribuída. [S1](#s1), [S3](#s3) |

## 2. Segurança — 6 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.input-security` — entradas, injeção e falhas | `topic.problem-solving`: funções/entradas; para começar higiene de segredos, basta já lidar com configuração/credenciais | Começar imediatamente, junto de `topic.git-changes`, não depois de bancos. Acrescentar parâmetros SQL quando estudar `topic.sql-queries`; redaction junto de logs | Segurança deve integrar o ciclo de desenvolvimento. Os vários subtópicos entram no momento em que a respectiva fronteira aparece. [S4](#s4) |
| `topic.access-control` — identidade, sessões e autorização | `topic.http-basics`: requisições e headers; rotas simples na linguagem escolhida | Autenticação versus autorização e verificação de propriedade antes de recursos privados. Sessões/hashing com bibliotecas apropriadas depois; caminhar com `topic.api-contracts`, sem exigir identidade federada | O primeiro recurso privado já precisa de uma decisão de acesso. Não é necessário implementar OAuth ou criptografia própria para estudar isso. [S4](#s4) |
| `topic.identity-providers` — OAuth/OIDC e credenciais | `topic.access-control`: sessão/token e autorização; `topic.browser-http`: cookies/origins; `topic.network-transport`: TLS, apenas os subtópicos relacionados | Depois de compreender uma sessão local e o objetivo do provedor. Estudar fluxos, validação, abuso, expiração e rotação; manter paralelo com rede e contratos | Identidade federada agrega fronteiras, redirects e ciclo de vida de credenciais; não deve ser o primeiro contato com controle de acesso. Esta ordem é inferência, não currículo da OWASP |
| `topic.web-security` — navegador, SSRF e uploads | Entrada parcial conforme ameaça: `topic.web-interface` para HTML/XSS; `topic.browser-http` para cookies/CSRF; `topic.http-basics` para SSRF; leitura/escrita de arquivos em `topic.debugging` para uploads | Estudar cada risco quando surgir a superfície correspondente. `topic.input-security` e `topic.access-control` são companheiros; não acumular todos os mínimos em um bloqueio único | XSS, CSRF, SSRF e uploads não têm o mesmo conjunto de pré-requisitos. Tratar o tópico como indivisível atrasaria proteções úteis. [S4](#s4) |
| `topic.data-security` — isolamento, privacidade e criptografia | Classificação/minimização não exigem outro tópico. Para isolamento por usuário/tenant: base de `topic.access-control` e recursos/dados de `topic.relational-modeling`; para transporte seguro: TLS em `topic.network-transport` | Classificar e evitar exposição desde os primeiros dados reais; isolar recursos antes de compartilhá-los; estudar retenção e exclusão conforme o caso. Caminhar com `topic.responsible-ai` no envio de dados a modelos | O tópico precisa ter entradas por risco, sem adiar privacidade até uma suposta fase final de segurança. [S4](#s4) |
| `topic.security-operations` — dependências, ameaças e resposta | Para dependências, um projeto com pacotes; para threat modeling, fluxo simples de `topic.requirements`; para auditoria, início de `topic.structured-logs` | Dependências, defaults e riscos começam cedo. Integridade de build acompanha `topic.continuous-delivery`. Resposta a credenciais comprometidas se aprofunda com `topic.incident-response`; este último não é requisito para abrir o tópico | O agrupamento contém práticas de início e de maturidade operacional. Não transformar a parte avançada em bloqueio da parte inicial. [S4](#s4) |

## 3. Containers, entrega e infraestrutura — 4 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.containers` — ambientes e containers | `topic.shell`: navegar/executar comandos; `topic.processes`: processos, configuração e portas, em nível básico | Começar por imagem/container, depois Dockerfile, volumes, rede e Compose. Usar um programa pequeno; não exigir Kubernetes, sistemas distribuídos ou domínio de cloud | A documentação distingue objetos e mostra o fluxo local de desenvolvimento, teste e entrega. [S5](#s5) |
| `topic.continuous-delivery` — CI, deploy e rollback | `topic.git-changes`: commits; `topic.test-behavior`: executar testes básicos; comandos de execução/configuração do programa em `topic.processes` | CI pode começar antes da primeira API. Deploy exige um programa executável; health checks e rollback simples entram na primeira publicação. Containers são recomendação se essa for a entrega escolhida, não requisito. Compatibilidade de schema se aprofunda com `topic.database-evolution` | Separar o início de CI da entrega completa evita exigir todo o ambiente de produção antes de aprender automação. O Docker ilustra essa integração, não torna seu uso obrigatório. [S5](#s5), [S7](#s7) |
| `topic.cloud-networking` — rede e acesso na cloud | `topic.network-transport`: DNS/TLS/portas; `topic.processes`: configuração e serviço local. Identidade/permissões básicas podem começar em paralelo com `topic.access-control` | Compreender exposição, proxy e privilégios antes de publicar recursos sensíveis. Pode acompanhar o primeiro deploy e os containers; nenhum dos dois precisa ser concluído antes | Não criar dependência circular com containers: porta local e DNS/TLS são a base compartilhada. Contextualizar IAM por recurso e responsabilidade, sem exigir desenho multi-região. [S4](#s4), [S5](#s5) |
| `topic.infrastructure-changes` — infraestrutura declarativa e rollout | `topic.continuous-delivery`: configuração e entrega reproduzível; `topic.cloud-networking`: recursos/rede usados no ambiente escolhido | Começar com plano/revisão de uma mudança pequena; flags podem entrar junto de entrega, antes de orquestração. Rollout gradual ganha sentido com `topic.service-telemetry` e checks de `topic.service-objectives`. Orquestração de containers exige a base de `topic.containers` somente nessa parte | Um tópico composto não deve forçar o usuário a aprender um orquestrador para estudar flags ou infraestrutura declarativa |

## 4. Observabilidade e confiabilidade — 4 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.structured-logs` — logs e correlação | Programa executável e leitura de erros em `topic.debugging`; correlação HTTP acrescenta `topic.http-basics` | Logs estruturados, níveis e redaction desde o primeiro serviço. Request IDs e propagação depois, em paralelo com APIs. Não esperar tracing distribuído | Logs já ajudam no código local; correlação acrescenta contexto quando uma operação atravessa componentes. [S6](#s6) |
| `topic.service-telemetry` — métricas, traces e dashboards | Um serviço com operações identificáveis; `topic.structured-logs`: eventos/contexto, como preparação recomendada, não requisito matemático para estudar métricas | Métricas e distribuição de latência antes de dashboards sofisticados. `topic.service-objectives` ajuda a escolher sinais; tracing agrega spans e propagação quando surgem dependências. Não exigir concluir sistemas distribuídos | Instrumentação e perspectiva do usuário orientam a escolha dos sinais. Logs, métricas e traces se complementam, mas não são uma fila universal obrigatória. [S2](#s2), [S6](#s6) |
| `topic.service-objectives` — SLIs, SLOs e degradação | `topic.requirements`: expectativa observável do usuário. Para health checks, serviço executável. Para degradação, noção de dependência/falha de `topic.remote-failures` | Definir indicador/objetivo conceitualmente pode anteceder a instrumentação. Cálculo real e error budget acompanham `topic.service-telemetry`. Liveness/readiness simples podem ser vistas junto do primeiro deploy | Objetivos dizem o que medir; telemetria fornece a observação. Um não precisa estar “100% concluído” para iniciar o outro. [S3](#s3), [S6](#s6) |
| `topic.incident-response` — diagnóstico e recuperação | `topic.debugging`: investigação; `topic.structured-logs`: evidência; serviço executável. Para rollback, base de `topic.continuous-delivery` | Começar com impacto, mitigação e registro de linha do tempo em um serviço pequeno. Depois adicionar telemetria, postmortems e objetivos de recuperação; restauração de dados acompanha `topic.database-evolution` | A prática inicial não exige SLO avançado, grande volume de tráfego ou conclusão de `topic.resilient-design`. A profundidade cresce com o sistema observado. [S2](#s2), [S3](#s3) |

## 5. Desempenho — 2 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.performance-measurement` — baselines e profiling | Um programa executável da linguagem escolhida; `topic.collections`: noção introdutória de custo e memória; `topic.processes`: recursos básicos | Benchmark local antes de depender de ambiente distribuído. Estudar carga representativa, latência e throughput; perfis CPU/heap/I/O conforme o sintoma. `topic.service-telemetry` complementa, mas não bloqueia profiling local | As ferramentas oficiais de diagnóstico distinguem perfil, trace, debug e estatísticas de runtime. Não é preciso instrumentar toda uma plataforma para medir um programa. [S8](#s8) |
| `topic.performance-improvements` — queries, caches e throughput | `topic.performance-measurement`: baseline e comparação. Acrescentar apenas a base da intervenção: `topic.query-performance` para queries; `topic.bounded-work` para pools; `topic.remote-failures`/`topic.queues` para trabalho remoto/assíncrono | Uma otimização por hipótese medida, depois comparar. Cache exige discutir invalidação e limite; índices/batching podem ser aprendidos e usados antes de dominar filas e pools. Não colocar todos os mínimos condicionais como uma conjunção | A precedência de medição é forte para recomendar uma intervenção. As diferentes técnicas têm requisitos distintos e não precisam ser estudadas na mesma sessão. [S2](#s2), [S8](#s8) |

## 6. Manutenção e evolução — 2 tópicos

| Tópico existente | Base mínima para começar | Ordem sugerida, paralelismo e aprofundamento | Justificativa editorial |
| --- | --- | --- | --- |
| `topic.safe-maintenance` — entender e modificar código existente | `topic.debugging`: rastrear comportamento; `topic.git-changes`: inspecionar mudanças; `topic.test-behavior`: proteção básica de comportamento | Pequenas correções começam cedo, junto de refactoring e leitura de código. Para a entrada básica, não exigir `topic.refactoring` completo, arquitetura avançada ou autonomia mid-level | Mudanças pequenas com testes relacionados favorecem revisão e raciocínio sobre impacto. O nível de autonomia avaliado pelo milestone permanece separado da entrada no estudo. [S7](#s7) |
| `topic.system-evolution` — compatibilidade, migração e dívida | `topic.safe-maintenance`: impacto e regressão. Requisitos condicionais: `topic.api-contracts` para API; `topic.database-evolution` para mudança de dados; configuração/build em `topic.continuous-delivery` para versões coexistentes | Primeiro mudança compatível e plano de descontinuação em uma fronteira conhecida; depois migração recuperável e coexistência de versões. A identificação de dívida pode começar antes, com evidência do custo recorrente | Evolução não é um assunto que começa apenas depois de microserviços; a superfície alterada determina a base técnica necessária. [S7](#s7) |

## Decisões para evitar ciclos e bloqueios artificiais

1. **Requisitos ↔ SLO ↔ telemetria:** começar com expectativas, depois um indicador/objetivo simples, instrumentar e refinar. Arestas de recomendação entre tópicos completos não podem virar três dependências rígidas.
2. **Logs ↔ segurança:** não esperar segurança completa para emitir logs; introduzir redaction e higiene de segredos na primeira emissão. Segurança operacional avançada volta aos mesmos logs depois.
3. **Security operations ↔ incident response:** higiene de dependências, threat modeling e auditoria entram primeiro; estudo de incidentes enriquece a resposta a comprometimento. Nenhum tópico completo é pré-requisito do outro.
4. **Containers ↔ rede cloud ↔ deploy:** shell, processo, configuração e portas permitem a primeira entrada. DNS/TLS e acesso seguro acompanham a primeira exposição. Uma plataforma gerenciada pode permitir deploy sem Docker.
5. **Módulos ↔ testes ↔ manutenção:** primeiras funções, contratos, testes de comportamento e mudanças pequenas evoluem juntos. Exigir independência completa em uma área para estudar outra impediria essa aprendizagem.
6. **Escala ↔ medição ↔ melhorias:** primeiro um programa e um baseline; a técnica de otimização vem depois do sintoma, com seus requisitos específicos. Escala horizontal não é a recompensa obrigatória por concluir performance.
7. **Infra/segurança como barreira de IA:** uma chamada a um modelo pode ser estudada com HTTP, validação, credenciais e limites de dados. Orquestração, replicação e consenso distribuído não são requisitos para `topic.model-integration`.

## Fontes primárias verificadas e limites da evidência

<a id="s1"></a>
**S1 — [CMU Software Engineering Institute: ATAM](https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/).** O método relaciona objetivos do negócio, atributos de qualidade, cenários e trade-offs. Sustenta estudar requisitos antes de avaliar escolhas arquiteturais; não prescreve monólito antes de microserviço ou uma ordem para os códigos do Compass.

<a id="s2"></a>
**S2 — [Google SRE: Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/).** Identifica latência, tráfego, erros e saturação como sinais principais, diferencia médias de distribuições e descreve uso da observação para comparação e investigação. Sustenta instrumentação orientada a sintomas e comparação de mudanças; o percurso pedagógico proposto é editorial.

<a id="s3"></a>
**S3 — [Google SRE: Service Level Objectives](https://sre.google/sre-book/service-level-objectives/).** Distingue indicadores, objetivos e acordos e parte dos comportamentos importantes para o usuário. Apoia a conexão entre requisitos, medida e confiabilidade; não exige concluir observabilidade antes de começar a discutir objetivos.

<a id="s4"></a>
**S4 — [OWASP Developer Guide: Principles of security](https://devguide.owasp.org/en/02-foundations/03-security-principles/).** Defende incorporar requisitos de segurança desde o desenho e o ciclo de desenvolvimento; descreve defaults seguros, mínimo privilégio e falha segura. Fundamenta segurança desde cedo. A subdivisão por superfície e os pré-requisitos da tabela são inferências pedagógicas, não uma sequência publicada pela OWASP.

<a id="s5"></a>
**S5 — [Docker Docs: What is Docker?](https://docs.docker.com/get-started/docker-overview/).** Define imagens, containers, registros, redes e persistência e descreve desenvolvimento/teste/entrega usando containers. Apoia esse encadeamento quando Docker é escolhido; não estabelece containers como requisito para qualquer CI ou deploy.

<a id="s6"></a>
**S6 — [OpenTelemetry: Observability primer](https://opentelemetry.io/docs/concepts/observability-primer/).** Relaciona instrumentação, sinais, experiência do usuário e contexto; explica logs, spans e traces e sua correlação. Sustenta aprofundar correlação conforme surgem operações entre componentes; não impõe “logs concluídos → métricas concluídas → tracing”.

<a id="s7"></a>
**S7 — [Google Engineering Practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html).** Argumenta por mudanças autocontidas, testes relacionados, menor custo de revisão e rollback mais simples. Sustenta a entrada antecipada em manutenção incremental; não define todos os cuidados de migração de dados nem uma ordem universal de arquitetura.

<a id="s8"></a>
**S8 — [Go: Diagnostics](https://go.dev/doc/diagnostics).** Diferencia profiling, tracing, debugging e estatísticas; descreve perfis CPU/heap e alerta sobre interferência de ferramentas de diagnóstico. Sustenta medir a parte relevante do programa e escolher a ferramenta por problema. Os princípios de diagnóstico são transferíveis; APIs/ferramentas concretas devem corresponder à linguagem escolhida.

## Cobertura e decisões abertas

Cobertos todos os tópicos dos domínios `architecture-system-design` (5), `security` (6), `docker-ci-cd-infrastructure` (4), `observability-reliability` (4), `performance` (2) e `maintenance-evolution` (2): **23/23**.

Para a consolidação, é preciso escolher uma representação que aceite pré-requisitos por subtópico e requisitos condicionais por técnica. Enquanto isso não existir, a recomendação conservadora é mostrar essas relações como explicações legíveis, sem implementar bloqueios rígidos por conclusão de tópico. Não converter milestones profissionais em níveis obrigatórios de acesso ao estudo.
