# Pesquisa do roadmap: fundamentos, linguagens e práticas

Data: 2026-11-16. Catálogo consultado: `src/growth/catalog-v2.json`, versão 2.1. Escopo: 27 tópicos existentes em oito domínios. Documento de pesquisa para a proposta consolidada; não altera o catálogo, a aplicação ou os requisitos dos milestones.

## Como interpretar a ordem

As sequências abaixo são **propostas editoriais para o Compass**, apoiadas nas dependências conceituais e nas fontes ao final. Nenhuma fonte valida esta sequência completa ou os níveis profissionais do produto. A ordem de capítulos de um manual ajuda a localizar conteúdos; não prova que todo capítulo anterior deva ser concluído.

- **Base mínima:** conhecimento necessário para aproveitar a parte indicada do tópico, independentemente de curso, porcentagem estudada ou autoavaliação. Quando a base é parcial, os subtópicos são explicitados.
- **Recomendação:** sequência útil para reduzir atrito, que pode ser adaptada à experiência e à necessidade atual.
- **Paralelo:** trilhas que podem avançar juntas; não é sugestão de estudar tudo simultaneamente.
- Os números representam posições **dentro de uma trilha**, não semanas, estágios profissionais ou bloqueios globais. O usuário pode explorar qualquer tópico.

Escolher **uma linguagem principal**. Fundamentos são aprendidos com pequenos programas nessa linguagem; não há necessidade de terminar fundamentos abstratos para só então começar a programar. Go, TypeScript/Node e Python são alternativas. Python de apoio à IA pode entrar mais tarde na rota Go/TS, conforme a política existente, sem bloquear uma integração de modelos feita na linguagem principal.

## Ordem por tópico

### Fundamentos e estruturas de dados

| Tópico existente | Posição sugerida | Base mínima para começar / dependência parcial | Recomendações e paralelismo | Apoio |
| --- | --- | --- | --- | --- |
| `topic.problem-solving` — Problem decomposition and control flow | Fundamentos 1 | Nenhum tópico anterior. Começar por entradas/saídas, valores e controle de fluxo na linguagem escolhida. | Funções vêm após expressões e controle básico; recursão pode ficar para uma segunda passagem. Git e terminal começam em paralelo. | F1, F3, F5 |
| `topic.memory` — Variable scope and how data changes | Fundamentos 2 | Variáveis, funções e execução básica de `topic.problem-solving`; não exigir recursão. | Escopo começa com funções; referências/cópias/mutação aprofundam junto de coleções e tipos da linguagem. Não exigir gerenciamento manual de memória. | F3, F5 |
| `topic.debugging` — Errors, debugging and program execution | Transversal desde Fundamentos 1 | Um programa pequeno que o usuário consiga executar e observar. | Leitura de execução e erros começam cedo; breakpoints e arquivos entram conforme o programa cresce. Não adiar debugging até terminar a linguagem. | F4, F5 |
| `topic.data-correctness` — Time, money and text correctness | Fundamentos aplicados; revisitar em dados/APIs | Tipos, operações e funções de `topic.problem-solving`. | Determinismo e Unicode podem surgir cedo; datas/fusos e dinheiro entram ao representar esses dados. Estudar antes de depender de aritmética monetária ou datas em produção, sem bloquear todo backend. | F5; ordem editorial |
| `topic.collections` — Collections and complexity | Estruturas 1, junto da linguagem | Loops, funções e comparação de valores de `topic.problem-solving`. | Primeiro operações em arrays/listas, maps e sets; depois busca, ordenação e custo. Pilhas/filas precedem a aplicação de DFS/BFS. A linguagem fornece exemplos concretos em paralelo. | F1, F5 |
| `topic.traversal` — Trees, graphs and traversal | Estruturas 2, quando o problema pedir | Representação de coleções e controle de fluxo; pilha para DFS iterativo, fila para BFS e conjunto de visitados de `topic.collections`. | Nós/arestas e adjacência antes de travessias; recursão apenas para a variante recursiva de DFS. Não condicionar APIs, SQL ou IA básica à conclusão de grafos. | F1; seleção de subconjunto editorial |

### Rota Go

| Tópico existente | Posição sugerida | Base mínima para começar / dependência parcial | Recomendações e paralelismo | Apoio |
| --- | --- | --- | --- | --- |
| `topic.go-modeling` — Go packages, types and interfaces | Go 1 | Rodar pequenos programas e reconhecer variáveis/funções de `topic.problem-solving`, aprendidos em Go. | Módulos e pacotes cedo; structs e métodos antes de interfaces. Slices/maps junto de `topic.collections` e `topic.memory`; não é necessário terminar esses tópicos primeiro. | F2, F3 |
| `topic.go-errors` — Go errors and resource lifetime | Go 2 | Funções, retornos e uso básico de pacotes de `topic.go-modeling`; reconhecer falhas com `topic.debugging`. | Retornos de erro e `defer` antes de fazer I/O de forma séria. Wrapping e `errors.Is/As` depois de erros simples. Context/deadline acompanha requisições ou tarefas, não bloqueia aprender `defer`. | F2, F3 |
| `topic.go-services` — Go HTTP services and persistence | Go 3: primeiro HTTP, depois persistência | Pacotes/funções de `topic.go-modeling`, erros básicos de `topic.go-errors`; requisição/resposta de `topic.http-basics` para handlers. **SQL básico de `topic.sql-queries` apenas para a parte de persistência.** | Handlers, JSON e validação podem começar enquanto SQL é estudado. Testes de comportamento e segurança de entradas acompanham a primeira API. Não exigir transações avançadas para começar um handler. | F2; junção com HTTP/SQL editorial |
| `topic.go-tooling` — Go testing and delivery tools | Transversal desde Go 1 | Código Go executável para formatter/build/documentação; uma função com resultado observável para testes. | `go fmt` e build desde o início; `go vet` com os primeiros módulos; testes/tabelas/subtests junto de `topic.test-behavior`. Cobertura e flags entram conforme necessário. Não colocar todo o tópico depois de APIs. | F3 |
| `topic.go-concurrency` — Go generics and concurrency | Go 2–4, duas partes independentes | **Generics:** funções/tipos/interfaces de `topic.go-modeling`. **Concorrência:** execução de funções, estado compartilhado de `topic.memory` e ciclo de vida/cancelamento de `topic.task-lifecycle`. | Generics não é pré-requisito para goroutines, nem o contrário. Goroutines/canais antes de coordenação avançada; mutexes junto de `topic.synchronization`; race detector com testes. Context de `topic.go-errors` acompanha cancelamento seguro. APIs e SQL não são requisitos para os primeiros exemplos concorrentes. | F2; divisão editorial; F2 não cobre generics modernos |

### Rota TypeScript / Node.js

**Lacuna a explicitar na futura interface:** `topic.typescript-contracts` não substitui conhecimento de JavaScript. Para quem começa do zero, `topic.problem-solving` e `topic.memory` devem ser praticados em JS/TS antes de narrowing e generics. Identificar módulos, funções, objetos, valores e execução JS é uma base de entrada, não um novo tópico já existente nem a exigência de aprender Go ou Python. O Handbook recomenda começar por JavaScript quando não há experiência prévia. [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)

| Tópico existente | Posição sugerida | Base mínima para começar / dependência parcial | Recomendações e paralelismo | Apoio |
| --- | --- | --- | --- | --- |
| `topic.typescript-contracts` — TypeScript types and runtime validation | TS 1 | Base JS acima; funções, valores e objetos de `topic.problem-solving` / `topic.memory`. | Tipos/interfaces e unions antes de narrowing avançado e generics. Validação em runtime acompanha entradas externas e APIs; não é necessário dominar generics para escrever um endpoint. | F6 |
| `topic.node-async` — Node.js asynchronous execution | Node 1, paralelo a TS básico | Funções, callbacks e tratamento de erros em JS; não depende de concluir todos os tipos de TS. | Promises antes de `async/await`; erros assíncronos antes de chamadas remotas confiáveis; bloqueio do event loop deve ser conhecido ao servir requisições. Não exige goroutines, threads ou o tópico geral de concorrência inteiro. | F4 |
| `topic.node-services` — Node.js modules and API delivery | Node 2 | Módulos/funções em JS/TS; `topic.http-basics` para endpoints; promises/erros de `topic.node-async` para I/O assíncrono. | Módulos e build podem começar antes de HTTP; tipos/validação de fronteiras de `topic.typescript-contracts`, testes e segurança de entradas acompanham APIs. Persistência só quando SQL for necessário; não consta como bloqueio de todo o tópico. | F4, F6; sequência editorial |
| `topic.node-dependencies` — Node.js dependencies and runtime diagnosis | Transversal: início e aprofundamento posterior | Instalar/executar um programa Node para dependências/lockfiles; aplicação que execute para diagnóstico. | Seleção de pacotes, semver e lockfile desde o primeiro projeto. Falhas de módulo após uso de módulos. Diagnóstico de memória depois de `topic.memory`, `topic.debugging` e experiência com runtime; não adiar lockfiles por essa parte avançada. | F4; separação editorial |

### Rota Python

| Tópico existente | Posição sugerida | Base mínima para começar / dependência parcial | Recomendações e paralelismo | Apoio |
| --- | --- | --- | --- | --- |
| `topic.python-basics` — Python collections, functions and modules | Python 1 | `topic.problem-solving` praticado em Python, em paralelo se for a primeira linguagem. | Funções/coleções antes de módulos maiores; exceções e context managers com I/O. Type hints ajudam contratos, sem exigir tipagem avançada para scripts iniciais. | F5 |
| `topic.python-services` — Python environments, testing and APIs | Transversal desde Python 1; HTTP depois | Executar Python para ambientes; funções de `topic.python-basics` para testes; `topic.http-basics` para clientes/endpoints. | Venv e instalação reproduzível antes da primeira dependência externa. Testes com `topic.test-behavior`. Timeout/erros de cliente com HTTP; workers seguros depois de ciclo de vida/cancelamento de tarefas, não antes de poder criar um venv. | F5, F8; sequência editorial |
| `topic.python-data` — Python data processing and AI integration | Python 2, em paralelo a serviços | Coleções, funções, módulos e arquivos de `topic.python-basics` / `topic.debugging`. | JSON/CSV e iteradores não exigem uma API própria nem uma LLM. Ambientes reproduzíveis antes de instalar bibliotecas externas. A parte de cliente IA acompanha `topic.model-integration`; integração remota com Go/TS pede contratos HTTP, mas processamento local de arquivos não. | F5; junção IA editorial |

### Git, design e testes: trilhas de apoio contínuas

| Tópico existente | Posição sugerida | Base mínima para começar / dependência parcial | Recomendações e paralelismo | Apoio |
| --- | --- | --- | --- | --- |
| `topic.git-changes` — Git commits, branches and pull requests | Git 1, desde o primeiro programa | Criar/editar arquivos; terminal básico de `topic.shell` ou uma interface Git equivalente. Nenhuma linguagem completa. | Repositório, staging, commits e proteção de segredos primeiro; branches/remotos/PR quando houver mudanças para compartilhar. Git acompanha a linguagem. | F7 |
| `topic.git-collaboration` — Git collaboration and safe recovery | Git 2 | Commits, branches e histórico de `topic.git-changes`. | Merge e conflitos antes de comparar rebase; revert junto de recuperação segura. Revisão de diffs e colaboração evoluem com mudanças reais, não exigem completar APIs ou bancos. | F7 |
| `topic.git-release` — Git investigation and release workflow | Git 3, com antecipações | Histórico e referências de `topic.git-changes`; diferenças entre branches para estratégias de integração. | Tags/stash podem surgir cedo. Reflog após compreender referências; bisect quando existe uma checagem reproduzível da regressão. Uma checagem pode ser simples: não exigir todo `topic.test-integration`. | F7; recorte editorial |
| `topic.cohesion` — Cohesion, coupling and clear contracts | Design 1, junto de funções/módulos | Funções e responsabilidades observáveis de `topic.problem-solving`; módulos básicos na linguagem escolhida para a parte modular. | Nomes e funções pequenas desde o início; encapsulamento e dependências explícitas ao crescer. Não depender de padrões de projeto nem de arquitetura distribuída. | F8; ordem editorial |
| `topic.boundaries` — Dependency inversion and testable boundaries | Design 2, com I/O real | Funções/módulos, contratos de `topic.cohesion` e entendimento de um efeito externo (arquivo, HTTP ou banco). | Testar regras isoladamente em paralelo a `topic.test-isolation`; interfaces da linguagem ajudam, mas não exigir classes/interfaces nominais. Não exigir um banco já dominado para separar transporte das regras. | F8; aplicação editorial |
| `topic.refactoring` — Refactoring and abstraction trade-offs | Design 2–3, após código existente | Compreender o comportamento do código; `topic.cohesion`; saber preservar comportamento com verificações de `topic.test-behavior`. | Pequenos refactors cedo; padrões e custo de abstração depois de observar problemas reais. Testes apoiam mudança segura; aprender a escrever um teste não depende de dominar refactoring. | F8 |
| `topic.test-behavior` — Behavior tests and regression coverage | Testes 1, junto das primeiras funções | Uma função/regra com entrada e resultado observável na linguagem principal. | Assertions e casos de borda cedo; regressões junto de debugging. A classificação de testes evolui com HTTP/banco, sem exigir integração antes do primeiro teste de função. | F3, F8 |
| `topic.test-isolation` — Test isolation and determinism | Testes 2, quando aparecem efeitos externos | Assertions/casos de `topic.test-behavior` e reconhecer dependências/efeitos de `topic.cohesion`. | Tempo, aleatoriedade e I/O conforme aparecem; doubles e boundaries em paralelo. Não exigir concluir `topic.boundaries` para aprender fakes, nem exigir fakes para aprender boundaries: ambos compartilham a mesma base, evitando ciclo. | F8; desenho da dependência editorial |
| `topic.test-integration` — Database, API and failure-path tests | Testes 2–3, por integração existente | `topic.test-behavior` e entender a integração específica. **DB:** modelagem/queries; **API:** HTTP/contratos; **autorização:** `topic.access-control`; **rollback:** `topic.transactions`. | API e DB são ramificações, não barreiras mútuas. Testes da primeira API não devem esperar completar SQL; testes de repositório não precisam esperar OAuth. Diagnóstico de flakiness se aprofunda com isolamento. | F8; ligação ao catálogo editorial |

## Sequências de referência e pontos de encontro

Sequências sugeridas, não listas de conclusão obrigatória:

- **Base:** entradas/saídas → variáveis e fluxo → funções → coleções básicas → busca/ordenação/custos. Escopo, debugging, Git e nomes claros acompanham essas etapas; recursão e grafos aprofundam depois.
- **Go:** linguagem/módulos + formatter → erros + testes de funções → handlers HTTP → persistência quando SQL estiver disponível. Concorrência é uma ramificação; generics é outra.
- **TS/Node:** base JS → tipos simples e módulos; em paralelo promises/erros → API com validação e testes. Instalação reproduzível começa no início; diagnóstico avançado vem depois.
- **Python:** fundamentos concretos + venv → módulos/arquivos/testes → dados locais **ou** clientes/endpoints HTTP; integração IA segue a necessidade e suas bases próprias.
- **Design/testes:** funções e contratos → testes de comportamento → isolamento e boundaries em paralelo → refactoring e testes das integrações utilizadas.

Pontos de encontro com outras áreas: linguagem + HTTP habilitam serviço; serviço + SQL habilitam persistência; conhecimento do efeito externo + testes de comportamento habilitam testes dessa integração. Aprender transações, TLS, filas ou todas as formas de autenticação não é condição para começar testes ou organização de código.

## Decisões para a futura modelagem

1. **Dependências parciais não devem virar bloqueios do tópico inteiro.** Usar, por exemplo, `topic.go-services` com base HTTP para a primeira passagem e apontar `topic.sql-queries` para a parte de persistência.
2. **Rotas de linguagem são alternativas.** Não criar uma aresta Go → TypeScript → Python. Conhecimento equivalente pode satisfazer a base de entrada sem nova marcação obrigatória.
3. **Evitar dependências circulares artificiais.** Fundamentos e linguagem inicial são aprendidos juntos; tooling/testes de linguagem e testes gerais compartilham entrada por funções; boundaries e test isolation compartilham entrada por efeitos externos.
4. **O catálogo tem tópicos heterogêneos.** `go-concurrency` reúne generics e concorrência; `python-services` mistura ambiente básico e workers; `node-dependencies` mistura lockfile básico e memória avançada. Conservar os tópicos, mas explicitar duas passagens e subpartes. Não usar simplesmente o índice do tópico como “dificuldade”.
5. **Não confundir prontidão para estudar e capacidade prática.** A base é uma justificativa legível, com confirmação humana se necessária. Nem checklist inteiro marcado nem status “independente” devem ser exigidos automaticamente para abrir o próximo assunto. Isso preserva a separação do produto entre histórico de estudo e competência.

## Fontes consultadas e limites da evidência

Consultadas em 2026-11-16. Os fatos abaixo são evidência verificável; as decisões de ordenação das tabelas são inferências editoriais explicitadas.

| ID e fonte primária | O que a fonte sustenta | Limite / uso editorial no Compass |
| --- | --- | --- |
| F1 — [MIT 6.006, syllabus](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/pages/syllabus/) | O curso pressupõe programação básica e matemática discreta; cobre estruturas, busca em grafos e análise de desempenho. | É um curso universitário completo. Não importar toda a matemática ou sua conclusão como barreira para coleções práticas, backend ou IA. |
| F2 — [Go: Effective Go](https://go.dev/doc/effective_go) | Distingue tipos, slices/maps, interfaces, erros, recursos e primitivas concorrentes. | O próprio texto alerta que não cobre módulos e generics modernos. Serve para escopo conceitual, não para justificar sozinho uma sequência moderna de Go. |
| F3 — [Go tutorial: Add a test](https://go.dev/doc/tutorial/add-a-test) | Introduz teste de uma função dentro do tutorial de criação de módulo. | Apoia começar testes com funções; não exige estudar serviços primeiro nem comprova a posição exata de todos os tópicos Go. |
| F4 — [Node.js: Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) | Explica os limites do event loop/worker pool e por que trabalho bloqueante prejudica o atendimento de clientes. | Sustenta trazer execução assíncrona para perto da construção de serviços. Não exige aprender uma implementação de scheduler ou todos os tópicos de concorrência. |
| F5 — [Python Tutorial](https://docs.python.org/3/tutorial/) | Declara pressupor conhecimentos básicos de programação e organiza coleções, funções, módulos, I/O, erros e ambientes. | Não é um curso para quem nunca programou. Fundamentos com exemplos Python e antecipar venv são adaptações editoriais, não a imposição de terminar o sumário. |
| F6 — [TypeScript Handbook: Introduction](https://www.typescriptlang.org/docs/handbook/intro.html) | Caracteriza TS como verificador estático de JS e recomenda base JS para iniciantes sem essa experiência. | Fundamenta a nota de entrada JS e a distinção entre tipos estáticos e execução. Não comprova que narrowing/generics precisam preceder promises ou toda API. |
| F7 — [Pro Git, livro oficial disponível no site Git](https://git-scm.com/book/en/v2) | Separa fundamentos, branches, colaboração e ferramentas de investigação/recuperação. | A sequência do livro informa o agrupamento, mas tags e recuperação podem ser introduzidas antes conforme necessidade. Git não depende de domínio de uma linguagem. |
| F8 — [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) | Relaciona testes a comportamento observável, apoio à mudança/refactoring e feedback sobre acoplamento e design. | Experiência de uma organização, não experimento que valida o roadmap. Justifica introdução precoce de testes; a separação de bases parciais entre testes/design é proposta do Compass. |
