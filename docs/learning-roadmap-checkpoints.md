# Roadmap — checkpoints opcionais de construção e comunicação

Implementação: 2026-11-17. Sugestões editoriais aprovadas após a pesquisa de ordem e o desenho do roadmap. Não alteram o Standard, os requisitos dos milestones ou o estado das competências.

## Intenção

Nos encontros úteis entre assuntos, sugerir algo pequeno para construir ou uma evolução de um projeto existente. Junto disso, oferecer temas concretos para explicar o que se aprendeu em um post, vídeo ou nota pessoal. A publicação é opcional e não é requisito profissional do Compass.

O exemplo contínuo é um rastreador de gastos: CLI → API → operação transacional → aplicação publicada/observável → recurso de categorização com IA. A pessoa pode aplicar o mesmo recorte ao próprio projeto. Não é preciso abrir cinco repositórios nem construir todos os projetos.

## Pontos de entrada

| ID | Sugestão | Âncora e momento | Comunicação |
| --- | --- | --- | --- |
| `first-cli` | Construir uma CLI pequena | `topic.collections`, depois das bases de funções/coleções/I/O pertinentes | Escolha das estruturas e tratamento de arquivos inválidos |
| `first-api` | Iniciar uma API persistente | Serviço da linguagem principal; `topic.api-contracts` como alternativa contextual no mapa | Caminho da requisição e contrato de erro |
| `consistent-writes` | Acrescentar uma transferência com rollback | `topic.transactions`, inicialmente atomicidade e rollback | Bug evitado pela transação; limites do teste de rollback |
| `operate-api` | Publicar e observar a API | `topic.continuous-delivery`; logs/telemetria como âncoras alternativas | Investigar uma falha; distinguir deploy de migration |
| `deploy-aws` | Levar a mesma API à AWS com uma opção de compute | `topic.cloud-networking` | Escolher compute; verificar custos e limpeza |
| `evaluate-ai` | Acrescentar e avaliar categorização assistida | `topic.ai-evaluation` ou `topic.model-integration` | Comparar regras/modelo; distinguir JSON válido de resposta correta |

São momentos de orientação, não portas de acesso. Uma sugestão pode aparecer com estudo parcial; o detalhe explicita quais partes do conhecimento usar. Go, TS/Node e Python são rotas alternativas para a primeira API.

## Conteúdo do detalhe

Cada checkpoint contém: quando aproveitar a sugestão, problema proposto, primeiro recorte, evolução do mesmo projeto, critérios observáveis de verificação, tópicos e partes de conhecimento relacionados e duas ideias de comunicação com um ângulo concreto.

Os critérios ajudam a inspecionar o resultado, sem conferir automaticamente domínio prático. O único destino para registrar contexto/evidência é a área de projetos já existente. Não há botão para concluir checkpoint, marcar competências, publicar conteúdo ou enviar mensagens.

## Apresentação

- **Mapa:** nó escuro, distinto dos tópicos amarelos, com título curto e ícone Lucide. Liga-se por ramo pontilhado ao tópico relevante. É uma folha opcional, nunca um pré-requisito para o próximo tópico.
- **Lista:** chamada compacta “Optional · Build & explain” após o tópico de referência. Abre o mesmo detalhe em um modal nativo.
- Um checkpoint aparece uma vez por visualização. O mapa usa a âncora disponível mais pertinente; a lista prioriza a linguagem principal quando aplicável.
- Os detalhes só ocupam a tela ao serem abertos. Escape, fechar e clicar no fundo encerram o modal; o navegador mantém o comportamento nativo de foco.

## Dados e validação

Metadados estáticos em `src/roadmap/checkpoints.ts`; seleção da âncora em `checkpointPlacements`. Não há migration ou seed novos, chamadas de IA, curso obrigatório ou novo progresso persistido.

O layout reserva espaço para as folhas opcionais e recalcula os caminhos dos tópicos. Ligações de conhecimento que atravessam a altura de um checkpoint passam por fora dele, evitando sugerir que o projeto se tornou uma dependência.

Testes verificam referências ao catálogo, ausência de duplicatas, rotas de linguagem, abertura/fechamento do detalhe, conteúdos de construção/comunicação e ausência de sobreposições em larguras móveis e desktop.

## Extensão AWS — 2026-11-17

O sexto checkpoint, “Take your API to AWS”, se conecta a `topic.cloud-networking`. Compara EC2, ECS/Fargate e Lambda + API Gateway como alternativas para um único deploy, inclui acesso, estimativa de custo, alertas e limpeza; RDS, S3 e CloudFormation são extensões graduais. Acrescenta duas ideias de post/vídeo. Ver [pesquisa e escopo AWS](research/aws-study-path.md).
