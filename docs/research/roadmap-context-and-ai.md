# Pesquisa de ordem — contexto profissional, ambiente, frontend e IA

Data: 2026-11-16. Base: catálogo v2.1, 92 tópicos/475 subtópicos. Este parecer cobre 20 tópicos de seis domínios. A sequência é uma proposta editorial; as fontes sustentam conceitos, não uma ordem universal nem os milestones do Compass.

## Como ler

“Base mínima” identifica conhecimento necessário para a parte citada; não significa concluir todos os subtópicos de um código, nem obter todas as suas competências como independentes. Recomendações não são dependências obrigatórias. Os tópicos continuam acessíveis. A coluna “Entrada / retorno” permite voltar ao mesmo tópico quando surge um novo contexto de aplicação.

## Ambiente e trabalho profissional

| Tópico | Entrada / retorno | Base mínima para a parte indicada | Em paralelo / recomendação |
| --- | --- | --- | --- |
| `topic.shell` | Começar junto da primeira linguagem; depois aprofundar pipes/redirecionamento. | Nenhum outro tópico: familiaridade com arquivos e editor é suficiente para começar. | `topic.git-changes`, `topic.problem-solving`. |
| `topic.processes` | Configuração, variáveis e logs ao executar programas; portas/SSH ao executar serviços. | `topic.shell` — navegar e executar comandos; um programa para inspecionar. | `topic.debugging`, `topic.structured-logs`, HTTP e containers; não esperar dominar Linux. |
| `topic.runtime-operations` | Sinais e encerramento com o primeiro serviço; diagnóstico e scripts mais tarde. | `topic.processes` — processo/configuração/logs; `topic.shell` — exit codes. | `topic.continuous-delivery`, `topic.incident-response`, medição de performance; nenhuma exige concluir a outra por inteiro. |
| `topic.requirements` | Desde o primeiro problema: usuário, regra, caso de erro e resultado esperado. | Nenhum tópico técnico. | `topic.problem-solving`, `topic.test-behavior`; aceitação observável ajuda a escolher testes. |
| `topic.scope-tradeoffs` | Com as primeiras tarefas: recorte pequeno; depois risco e negociação. | `topic.requirements` — problema e critérios de aceitação. | `topic.collaboration`, primeiras entregas e decisões de arquitetura. |
| `topic.collaboration` | Desde o início: pedir ajuda, comunicar dúvidas; revisão com os primeiros commits. | Nenhuma para comunicação; `topic.git-changes` apenas para a parte de revisão de mudanças. | Linguagem, Git e requisitos; não é uma etapa depois de dominar programação. |
| `topic.feature-ownership` | Depois de participar de uma entrega pequena; ampliar escopo conforme experiência. | `topic.requirements`, `topic.collaboration` e uma entrega com testes na linguagem escolhida — partes pertinentes. | `topic.scope-tradeoffs`, `topic.safe-maintenance`; frontend não é requisito para quem trabalha apenas em backend. |
| `topic.technical-communication` | Explicar decisões desde cedo; RFCs e mentoria quando houver contexto. | Nenhuma para registrar contexto; `topic.requirements` e uma decisão real para comparar alternativas. | `topic.feature-ownership`, `topic.architecture-requirements`; não criar dependência circular entre comunicação e arquitetura. |

O [MIT Missing Semester: Shell](https://missing.csail.mit.edu/2020/course-shell/) ensina navegação, comandos, caminhos e composição de ferramentas, com aulas amplamente independentes. A proposta de colocá-lo junto da linguagem é editorial. O [material de debugging/profiling](https://missing.csail.mit.edu/2020/debugging-profiling/) usa logs e diagnóstico de programas e dependências; isso sustenta a conexão entre execução, processos e investigação, sem exigir todo o domínio de infraestrutura. O [SFIA PROG](https://sfia-online.org/en/sfia-9/skills/programming-software-development) inclui testes, segurança, revisão e documentação mesmo no trabalho de menor complexidade; não mapeia os títulos profissionais do Compass.

## Frontend como trilha de apoio

| Tópico | Entrada / retorno | Base mínima para a parte indicada | Em paralelo / recomendação |
| --- | --- | --- | --- |
| `topic.web-interface` | HTML semântico e CSS podem começar cedo; eventos/formulários junto de JS. | Nenhum tópico para HTML/CSS; funções, objetos e eventos em JavaScript para a parte interativa. | HTTP e APIs; acessibilidade acompanha o primeiro formulário, não fica para o final. |
| `topic.frontend-data` | Estado/componentes e chamadas de API após uma tela simples; sessão/cache depois. | `topic.web-interface` — formulário/DOM/eventos; `topic.http-basics` — request/response; base JS assíncrona para fetch. | `topic.browser-http`, `topic.api-contracts`; a parte de sessão requer bases de `topic.access-control`, sem impedir aprender loading/error antes. |

A [MDN Core](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core) não exige conhecimento prévio para começar o conjunto de módulos e organiza conteúdo semântico, estilo e programação web. Isso apoia separar a entrada HTML/CSS da parte de programação; não torna frontend um pré-requisito de backend. Há uma **lacuna de representação**: o catálogo tem TypeScript/Node e fundamentos genéricos, mas não um tópico de JavaScript básico. A implementação futura deve mostrar essa base como uma observação explícita da rota JS/TS; não tratar `topic.typescript-contracts` ou Go como substitutos mágicos. Não propomos alterar o catálogo nesta pesquisa.

## Integração de IA

| Tópico | Entrada / retorno | Base mínima para a parte indicada | Em paralelo / recomendação |
| --- | --- | --- | --- |
| `topic.responsible-ai` | Antes/junto da primeira chamada: dados enviados, limites e revisão; aprofundar conforme o uso. | Nenhum tópico técnico para começar a reconhecer os riscos do caso de uso. | `topic.requirements`, `topic.input-security`; acompanha toda a trilha. |
| `topic.model-integration` | Após conseguir chamar um serviço externo e tratar JSON/erro numa linguagem. | Partes de `topic.http-basics`, erros na linguagem escolhida, segredos/validação de `topic.input-security` e dados/revisão de `topic.responsible-ai`. | `topic.model-operations` e primeira passagem de `topic.ai-evaluation`; não exige SQL, Python, agentes ou sistemas distribuídos completos. |
| `topic.model-operations` | Junto da primeira integração: tokens, custo, falhas e limites; telemetria mais rica depois. | `topic.model-integration` — uma chamada observável; não esperar completar streaming/schemas para medir custo. | `topic.structured-logs`; retries sofisticados podem aprofundar `topic.remote-failures` depois. |
| `topic.ai-evaluation` | Casos representativos e critérios desde a primeira integração; juízes/calibração depois. | Para casos/rubricas: `topic.requirements`; para executar/comparar respostas: parte de `topic.model-integration`. | `topic.model-operations`, `topic.test-behavior`; não exigir ferramenta/provedor de avaliação específico. |
| `topic.tool-use` | Depois de chamada/saída estruturada básica; começar com ferramenta estreita e autorizada. | `topic.model-integration` — schemas; funções/contratos na linguagem; validação de `topic.input-security`; autorização pertinente de `topic.access-control`. | Critérios de falha de `topic.ai-evaluation`, versionamento de prompts em `topic.model-operations`. |
| `topic.retrieval` | Busca/embeddings pode começar conceitualmente em paralelo a tools; depois avaliar RAG. | Coleções/busca de `topic.collections`; para o fluxo RAG, chamada/contexto de `topic.model-integration` e casos de avaliação de `topic.ai-evaluation`. | `topic.storage-choice` é apoio à escolha do mecanismo, não um curso inteiro obrigatório; `topic.python-data` somente quando a implementação escolhida usar Python. |
| `topic.bounded-agents` | Depois de uma ferramenta validada e um fluxo avaliado; limites vêm antes da autonomia. | Partes de `topic.tool-use`, budgets/falhas de `topic.model-operations`, dados/revisão de `topic.responsible-ai` e casos de falha de `topic.ai-evaluation`. | `topic.remote-failures`/`topic.bounded-work` para implementações concorrentes; não exigir RAG se o agente não faz retrieval. |
| `topic.ai-routing` | Após existir baseline e medição: qualidade, custo, latência e limites de cache. | `topic.ai-evaluation` — comparar alternativas; `topic.model-operations` — uso/custo; dados/isolamento de `topic.responsible-ai`. | Parte de cache em `topic.scaling` ou `topic.performance-improvements`; Python só para o subtópico de componentes Python, não para routing inteiro. |

Fontes verificadas e limites:

- [NIST AI RMF Playbook](https://www.nist.gov/itl/ai-risk-management-framework/nist-ai-rmf-playbook): confiança e risco no desenho, desenvolvimento, implantação e uso; Govern/Map/Measure/Manage. Fundamenta acompanhamento contínuo, não “segurança depois de aprender agentes”. Não prescreve SDK ou dependências entre os nossos códigos.
- [Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output): resposta conforme JSON Schema; sustenta aprender schema/validação antes de executar tool arguments. Saída bem formada não é prova de correção semântica.
- [Function calling](https://ai.google.dev/gemini-api/docs/function-calling): modelo produz argumentos; a aplicação integra a ferramenta; recomenda validação antes da execução, tratamento de erros e autenticação. Fundamenta o elo integração → ferramentas autorizadas. Não exige primeiro RAG, Python ou agente autônomo.
- [Gen AI evaluation overview](https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview): dataset do caso de uso, métricas, respostas e interpretação; comparação de modelos/prompts. Fundamenta avaliação antes de justificar routing/otimização por qualidade, não uma certificação de habilidade.
- [RAG overview](https://cloud.google.com/vertex-ai/generative-ai/docs/rag-engine/rag-overview): ingestão, transformação/chunks, embeddings, indexação, retrieval e geração. Fundamenta a ordem interna; o serviço/provedor e o vector store específicos não são requisitos do Compass.

**Stack e milestone são coisas diferentes da ordem de aprendizagem.** O modelo atual do Compass exige Python como apoio no caminho Backend + AI quando ele não é a linguagem principal. Isso não significa que seja um pré-requisito técnico para estudar integração com modelos em Go ou TypeScript. Esta proposta mantém os requisitos atuais dos milestones e recomenda abrir a trilha de IA quando a base mínima estiver presente; não adia tudo até concluir o milestone Mid-level ou Strong.

## Engenharia com auxílio de IA

| Tópico | Entrada / retorno | Base mínima para a parte indicada | Em paralelo / recomendação |
| --- | --- | --- | --- |
| `topic.ai-assisted-work` | Regras de revisão, credenciais e tarefas pequenas desde o primeiro uso de assistência. | Para aceitar código: conseguir ler a mudança e verificá-la com a base da linguagem; `topic.git-changes` para revisar/reverter; testes pertinentes de `topic.test-behavior` para comportamento. | Fundamentos, Git e testes. Não exige saber integrar uma API de modelo: usar assistência e construir um produto com IA são trilhas distintas. |
| `topic.ai-assisted-judgment` | Diagnóstico independente e riscos cedo; arquitetura e coordenação em retornos posteriores. | `topic.ai-assisted-work` — revisão/verificação; `topic.debugging` — investigar falhas; para dependências, partes de `topic.boundaries`. | `topic.safe-maintenance`, `topic.technical-communication`; evitar exigir “dominar arquitetura” antes de aprender a revisar código gerado. |

A ordem dessas duas linhas é inferência editorial baseada na necessidade de revisar/verificar o resultado (SFIA) e tratar riscos ao longo do uso (NIST). Essas fontes não validam um currículo específico de agentes de programação.

## Decisões para a consolidação

1. Ambiente, comunicação, requisitos e segurança acompanham entregas desde cedo.
2. IA integrada começa após HTTP/JSON/erros mínimos, com avaliação e risco desde a primeira versão; não aguarda infraestrutura avançada.
3. Tools e retrieval são ramificações paralelas; um agente não exige necessariamente retrieval.
4. Uma linguagem principal basta para começar. Python como apoio curricular continua separado do pré-requisito técnico de integração.
5. HTML/CSS podem começar sem programação; a parte interativa explicita a lacuna de base JS.
6. Comunicação/mentoria e infraestrutura/runtime são tópicos de retorno, sem esperar todas as partes avançadas para iniciar as básicas.
