# AWS como foco de cloud

Revisão: 2026-11-17. Extensão editorial do catálogo v2.2: 92 tópicos, 489 subtópicos (14 novos), 24 domínios. Não muda os 455 requisitos do Standard v1.1 nem converte estudo em competência.

## Decisão

AWS é a implementação de referência para estudar cloud neste caminho de backend + IA. Os fundamentos continuam transferíveis: rede, identidade, computação, armazenamento, observabilidade e operação. AWS aparece como ferramenta priorizável no perfil; a seleção pesa nas recomendações dentro do milestone, sem pular lacunas anteriores ou aumentar a senioridade automaticamente. As unidades AWS ficam disponíveis para consulta mesmo sem a seleção.

O objetivo inicial é conseguir explicar e operar uma API pequena na AWS, não memorizar o catálogo de serviços nem preparar uma certificação. EC2, ECS/Fargate e Lambda são alternativas: escolher uma primeiro. EKS, organizações com múltiplas contas, arquitetura multi-region e plataformas de ML ficam fora deste primeiro recorte.

## Sequência prática e pontos de entrada

| Momento | Tópico existente / novas unidades | Aplicação |
| --- | --- | --- |
| Antes do primeiro experimento | Cloud networking and access with AWS: conta, regiões, MFA do root e alertas de orçamento | Separar acesso diário do root; entender região/AZ, responsabilidade compartilhada e custos. Alertas de orçamento não são um teto de gastos. |
| Antes de dar acesso à aplicação | Mesmo tópico: IAM, políticas e credenciais temporárias | Identificar principal, ação, recurso e política de confiança. Usar role de workload e menor privilégio. |
| Ao desenhar a implantação | Mesmo tópico: VPC, subnets, rotas e security groups | Desenhar o caminho de uma requisição, restringir portas e manter o banco privado. Ler DNS/TLS e proxies em paralelo. |
| Primeira implantação | Mesmo tópico: EC2 **ou** Lambda + API Gateway; Containers: ECR + ECS/Fargate como terceira alternativa | Comparar controle do runtime, operação e custos. Container precisa das bases locais; Lambda precisa de limites, eventos e timeouts. Não exigir as três alternativas antes de publicar. |
| Quando a API precisar persistir | Database evolution: RDS PostgreSQL, acesso privado, backups e restore | Reutilizar SQL e migrations; verificar restauração em vez de presumir que ter backup garante recuperação. |
| Quando precisar de arquivos | Storage choice: objetos privados, presigned URLs e lifecycle no S3 | Adicionar anexos sintéticos ao mesmo projeto. Distinguir object storage de banco/volume e autorizar quem solicita cada URL. |
| Ao automatizar e operar | CI/deploy: OIDC e Secrets Manager; Structured logs: CloudWatch Logs; Service telemetry: dashboards e alarms | Restringir confiança da role de CI ao repositório/branch/ambiente esperado. Buscar uma requisição, definir retenção e exercitar um alarme com tratamento de dados ausentes. |
| Depois de um ambiente compreensível | Infrastructure changes: stacks/dependências e change sets/limpeza com CloudFormation | Descrever recursos, revisar substituições e dependências e repetir a criação/remoção. Dados retidos precisam de decisão explícita. |

É uma ordem parcial de estudo: S3 é opcional até surgir um caso de arquivos; logs acompanham a primeira implantação; infraestrutura como código pode começar com um recurso simples antes de terminar o tópico avançado. O milestone atual de cada tópico foi preservado e não bloqueia entrada parcial no estudo.

## Projeto e comunicação

O checkpoint opcional `deploy-aws`, ligado a `topic.cloud-networking`, propõe levar a API de despesas existente à AWS com **uma** opção de compute. O primeiro recorte inclui acesso, estimativa de custos, um endpoint e logs. RDS, S3 e CloudFormation são evoluções, não uma infraestrutura obrigatória de uma vez.

Duas sugestões de post, vídeo ou anotação privada:

- Por que escolhi EC2, Fargate ou Lambda para minha primeira API na AWS?
- Quais recursos da AWS quase esqueci de apagar? Inventário, alertas e verificação de limpeza.

## Fontes e limites

As fontes sustentam as capacidades e cuidados dos serviços; a sequência acima é uma decisão editorial para este produto, não uma ordem universal publicada pela AWS.

- [IAM: boas práticas](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html): federação, credenciais temporárias, roles, MFA e menor privilégio.
- [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html): acompanhamento de custo/uso e notificações.
- [Amazon VPC](https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html): isolamento, subnets, rotas e controles de rede.
- [Escolha de compute](https://docs.aws.amazon.com/decision-guides/latest/decision-guides/choosing-aws-compute-service.html): alternativas por necessidade operacional.
- [ECS/Fargate](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/Welcome.html) e [Lambda/API Gateway](https://docs.aws.amazon.com/lambda/latest/dg/services-apigateway.html): modelos de execução e integrações.
- [RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_GettingStarted.html) e [S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html): persistência gerenciada e object storage.
- [Roles OIDC/GitHub Actions](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-idp_oidc.html) e [Secrets Manager](https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html): credenciais de implantação e segredos de aplicação.
- [CloudWatch](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html) e [CloudFormation](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/Welcome.html): sinais operacionais e infraestrutura declarativa.

O [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/2026/technology/data) inclui AWS entre as plataformas de cloud mais utilizadas pelos respondentes. Mede uso autodeclarado, não demanda de vagas. Não estabelece que AWS seja a mais pedida no Brasil ou no mercado-alvo do usuário; essa comparação exigiria uma amostra de vagas por localidade, função e período. A preferência por AWS é suficiente para orientar o caminho sem depender dessa afirmação.

## Compatibilidade e banco

Os códigos e títulos dos 475 subtópicos anteriores foram preservados, assim como os vínculos de competências, domínios e milestones. As 14 unidades AWS possuem códigos novos e começam sem marcação. Títulos/escopos editoriais podem mencionar os exemplos de AWS; um estudo genérico anterior não é reclassificado como experiência AWS.

Aplicar `pnpm db:seed` insere as unidades e atualiza os textos editoriais de forma aditiva e idempotente. Não exige migration de schema. `career_profiles.stack_tools` já aceita texto em array; a opção AWS usa esse campo existente. A escolha é editável pelo perfil e não altera a linguagem principal, o objetivo ou o milestone.
