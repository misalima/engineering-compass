# Roadmap — proposta de visualização e interação

**Status:** interface aprovada e primeira implementação em `/roadmap` em 2026-11-17. **Pesquisa/desenho:** 2026-11-16. Complementa a [ordem de estudos e pesquisa](learning-roadmap.md). Esta especificação preserva a distinção entre estudo e capacidade prática.

## Decisão proposta

Uma página **Roadmap**, com duas visualizações do mesmo caminho: **Roadmap** e **Lista**. Não são dois produtos, duas sequências nem cópias independentes do progresso. Objetivo, stack, tópicos, relações e registros são compartilhados.

- **Roadmap:** entender o caminho, o que vem antes, as opções paralelas e os pontos de encontro.
- **Lista:** escolher uma próxima sessão, consultar subtópicos e acompanhar o progresso com menos navegação.

O esboço interativo desta proposta usa apenas nove tópicos existentes em três trilhas, com estados ilustrativos. É um recorte de navegação, não um diagnóstico do usuário nem o grafo completo dos 92 tópicos. Os títulos permanecem em inglês como no catálogo atual; os textos do esboço ajudam a discutir a interface em português. A língua final deve seguir o padrão do produto.

## Visualização Roadmap

### Organização espacial

Após revisão visual com uma referência de roadmap conectado, o Mapa usa **um diagrama contínuo com ramificações**, em vez de colunas de cards por domínio. Os tópicos se distribuem conforme suas bases visíveis; caminhos ortogonais conectam pontos de partida, bifurcações e encontros. O controle de até três trilhas determina o recorte, sem transformar as trilhas em três colunas independentes.

Os nós usam preenchimento quente, borda definida e seleção no verde do Compass. As opções de expandir grupos ficam recolhidas em “Branches in this map”, para liberar espaço ao percurso. A Lista mantém sua apresentação aprovada.

Cada tópico é um nó compacto contendo **somente o nome do tópico**. Permitir quebra de linha para preservar o título legível; reduzir altura/padding sem encolher excessivamente o texto. Não exibir domínio, status, contadores, barras de progresso ou avaliações dentro do card.

A seleção pode ser indicada por contorno/fundo e foco visível, sem acrescentar texto ao nó. O nome da trilha fica fora dos cards. Essa economia de informação dá mais espaço às conexões e permite enxergar mais do caminho.

Progresso de estudo, avaliações, domínio e motivo da recomendação aparecem no painel ao selecionar o tópico. A Lista mantém suas informações de acompanhamento. “Checklist estudado” continua separado de competência dominada.

### Conexões

A linha vertical indica a **ordem local sugerida**, não uma exigência de terminar o tópico anterior inteiro. As rotas principais e as ramificações ficam visíveis; selecionar um tópico acrescenta suas bases adicionais, evitando exibir todas as conexões ao mesmo tempo.

Para o tópico selecionado:

- destacar as bases relevantes e manter as outras opções legíveis;
- indicar base mínima e dependência condicional com rótulo textual; a cor nunca é a única diferença;
- mostrar a parte exata: “SQL para a parte de persistência”, em vez de “conclua SQL para liberar Go services”;
- explicar paralelismo no detalhe, sem conectar todas as combinações paralelas do catálogo;
- admitir que um tópico tenha entradas e retornos, sem duplicar seus registros.

Não alinhar todas as trilhas sob “Etapa 1, 2, 3” globais. Dois nós na mesma altura não têm necessariamente o mesmo nível de dificuldade. Não desenhar cadeados, não exigir arrastar nós nem usar uma tela infinita que dependa de zoom para ler.

### Seleção e detalhes

Clicar ou ativar um nó por teclado abre um painel de contexto: lateral quando há largura suficiente; abaixo do mapa ou em uma folha/modal no celular. O mapa mantém sua posição. Selecionar outro nó troca o conteúdo desse painel, sem navegar involuntariamente.

O painel contém título/domínio, estudo `2/5` separado de capacidade `1/4`, motivo da recomendação, bases mínimas, o que pode acompanhar e a ressalva de dependências parciais. Um único botão **Abrir tópico** leva à página existente, com checklist, avaliações e registro de estudo. Não colocar duas ações com nomes diferentes para o mesmo destino.

## Visualização Lista

Usar as mesmas oito trilhas como seções recolhíveis. A ordem dos tópicos é a mesma do mapa, com alternativas de linguagem identificadas. O modo Lista não transforma as trilhas em uma fila única de todos os tópicos.

Cada linha mostra título, domínio quando útil, estudo `2/5`, capacidade avaliada separadamente e indicação curta como “foco atual”, “pode acompanhar” ou “vale revisar a base”. A informação essencial aparece sem hover.

Expandir uma linha permite ver o checklist de subtópicos e marcar estudo usando a interação já existente. A avaliação prática continua na página do tópico. As marcações seguem a regra atual: registrar estudo com data; desmarcar preserva histórico. Não oferecer “concluir tópico” em massa, porque isso confundiria leitura com habilidade.

O detalhe de bases e relações é o mesmo das seleções do mapa. Deve ser possível acompanhar o estudo em Lista sem perder o contexto do caminho, e abrir a página completa quando necessário.

## Comportamento compartilhado

| Situação | Regra proposta |
| --- | --- |
| Primeira visita no desktop | Abrir Roadmap, com trilhas relevantes e um foco destacado. |
| Primeira visita em tela estreita | Começar em Lista pela praticidade; Roadmap continua disponível. |
| Trocar de visualização | Preservar tópico selecionado, trilhas em foco/recolhidas e filtros se houver. Não mudar recomendação nem progresso. |
| Voltar à página | Lembrar a última visualização escolhida; não forçar a preferência inicial novamente. |
| Redimensionar a janela | Adaptar o layout, sem trocar automaticamente a visualização que a pessoa escolheu. |
| Estudo já realizado | Mostrar a cobertura registrada; permitir revisar. Não presumir domínio prático. |
| Base sem registro | Mostrar a justificativa e permitir continuar; não inventar estudo anterior. |
| Mudança de objetivo/stack | Reorganizar a prioridade e as rotas em destaque; preservar registros e acesso às alternativas. |
| Tópicos fora da rota principal | Permanecer acessíveis nas trilhas recolhidas/alternativas; não desaparecer do catálogo. |

No roadmap em tela estreita, dar foco a uma trilha de cada vez e mostrar suas relações como conexões/detalhes acessíveis. Não reduzir o mapa de desktop a texto minúsculo. O esboço inicial ilustra principalmente a organização de desktop; esse modo móvel merece revisão própria antes de implementar.

## Continuidade com o produto atual

O Roadmap entra como destino de navegação. O catálogo **Study topics** continua servindo à exploração por domínio e busca; Roadmap serve à sequência e às relações. Lista e Roadmap ficam dentro da mesma página, compartilhando o mesmo conjunto de dados, em vez de criar um terceiro catálogo com regras divergentes.

Os cards/nós são usados como marcas compactas do mapa. A página e a Lista mantêm conteúdo em containers simples, respeitando a preferência já estabelecida por menos cards na tela. Usar os tokens do Compass, ícones Lucide e os padrões de hover/foco existentes.

O roadmap não precisa reproduzir a home, exibir um painel grande de métricas ou listar todo o texto das competências dentro dos nós. O foco é tornar o caminho legível e a próxima ação clara.

## Primeira implementação proposta

1. Alternância Roadmap/Lista com estado compartilhado.
2. Oito trilhas, rotas alternativas e prioridade da stack atual.
3. Nós do mapa apenas com título; linhas da Lista com cobertura de estudo; ambos com seleção e acesso ao contexto.
4. Conexões entre trilhas apenas para o tópico selecionado.
5. Painel de contexto único e acesso à página existente.
6. Lista recolhível com expansão do checklist.
7. Layout móvel, teclado, foco visível e rótulos que independem de cor.
8. Lembrar visualização e preservar dados ao alternar.

Zoom/pan de tela infinita, arrastar nós, geração automática de cronogramas, previsão de tempo e uma plataforma de cursos não fazem parte dessa primeira versão.

## Critérios para considerar a interface clara

- A pessoa identifica seu foco atual e uma opção paralela sem abrir vários tópicos.
- Entende por que uma base aparece e a qual parte do tópico ela se aplica.
- Consegue alternar Lista/Mapa e reconhecer o mesmo tópico/progresso.
- Encontra todos os tópicos, inclusive alternativas fora da stack principal.
- Não interpreta estudo concluído como cargo ou competência automaticamente adquirida.
- Consegue ler títulos, abrir detalhes e operar os controles no celular e por teclado.

## Pontos para revisar com o esboço

A proposta visual a discutir é **trilhas verticais paralelas**, em vez de um único caminho serpenteando por todos os domínios. O mapa é o modo de orientação; a Lista é o modo de acompanhamento. Três trilhas expostas e relações sob seleção são o ponto de partida para equilibrar aparência de roadmap e uso prático, sujeito à revisão do usuário.

### Feedback incorporado

A visualização Lista foi bem recebida. Para Roadmap, a preferência expressa foi por cards menores com somente o nome do tópico; os demais dados passam ao detalhe sob seleção. O esboço foi ajustado nessa direção, sem implementar a página na aplicação.

## Implementação — 2026-11-17

A página `/roadmap` oferece os dois modos, com acesso pela navegação desktop e móvel. Os dados estáticos de apresentação e relações estão em `src/roadmap/`; os registros continuam nas tabelas já existentes. Não foi necessária migration.

O mapa usa setas verticais visíveis e conexões entre trilhas sob seleção. Dependências condicionais são tracejadas; paralelismos explícitos não recebem seta sequencial. Conexões longas contornam o conteúdo por espaços entre colunas. Todos os controles de trilha ficam disponíveis; escolher uma quarta trilha substitui a mais antiga das três em foco.

O contexto selecionado fica abaixo do mapa; na Lista, dentro da linha expandida. A expansão da Lista reutiliza o checklist existente. As relações são explicações de entrada, sem bloqueios por porcentagem de estudo nem avaliações automáticas. Os nós do mapa exibem apenas o título.

Preferências de visualização/seleção/expansão ficam no navegador, com fallback quando armazenamento não está disponível. O modo inicial móvel é Lista; no mapa móvel, uma trilha recebe foco por vez. Usuários que escolhem outro modo mantêm essa preferência. Checklists com múltiplas instâncias recebem IDs acessíveis próprios.

## Revisão visual — referência de roadmap conectado

O usuário rejeitou a aparência em colunas de cards. A revisão usa um diagrama com nós compactos, rotas contínuas e ramificações pontilhadas, inspirado na referência enviada. O conteúdo da referência (tecnologias específicas, checkpoints e exercícios) não foi incorporado ao currículo.

As linhas principais mostram uma base de entrada por destino para evitar um emaranhado. Selecionar um tópico revela as bases adicionais. As relações completas continuam no painel de contexto; a simplificação visual não apaga requisitos nem bloqueia tópicos. Rotas de pais diferentes usam canais distintos, evitando que sobreposições pareçam criar dependências inexistentes.

O cálculo de layout está em `src/roadmap/layout.ts`, separado da renderização. Testes verificam posicionamento sem sobreposição, limites de largura, referências e direção das relações em diferentes larguras. Não há alteração no banco ou nas regras de estudo.

## Checkpoints de construção e comunicação

A pedido do usuário, o roadmap também apresenta seis [checkpoints opcionais de projetos e ideias de posts/vídeos](learning-roadmap-checkpoints.md). São ramos escuros no mapa e chamadas compactas na Lista, com detalhes em modal. Permanecem separados de estudo e capacidade prática; não são atividades obrigatórias nem passos que bloqueiam o caminho. Não foi necessário alterar o banco.
