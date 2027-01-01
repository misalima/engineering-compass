import { PATH_MODULES } from "./modules";
import type { PathTopic } from "./types";
import { topic as goSafeConcurrency } from "./topics/go-safe-concurrency";
import { topic as goConcurrencyParallelismGmp } from "./topics/go-concurrency-parallelism-gmp";
import { topic as goErrorsAcrossLayers } from "./topics/go-errors-across-layers";
import { topic as goHttpClient } from "./topics/go-http-client";
import { topic as goMemoryPprof } from "./topics/go-memory-pprof";
import { topic as goGormSqlxPoolTx } from "./topics/go-gorm-sqlx-pool-tx";
import { topic as nodeEventLoop } from "./topics/node-event-loop";
import { topic as nestjsDiScopesLifecycle } from "./topics/nestjs-di-scopes-lifecycle";
import { topic as nestjsRequestPipeline } from "./topics/nestjs-request-pipeline";
import { topic as nestjsDtoValidation } from "./topics/nestjs-dto-validation";
import { topic as nestjsExpressVsFastify } from "./topics/nestjs-express-vs-fastify";
import { topic as pgSlowQueryExplain } from "./topics/pg-slow-query-explain";
import { topic as pgPrismaPooling } from "./topics/pg-prisma-pooling";
import { topic as pgTransactionsDeadlocks } from "./topics/pg-transactions-deadlocks";
import { topic as pgMvccVacuum } from "./topics/pg-mvcc-vacuum";
import { topic as pgOffsetVsCursor } from "./topics/pg-offset-vs-cursor";
import { topic as pgExpandContract } from "./topics/pg-expand-contract";
import { topic as bullmqRedisResilience } from "./topics/bullmq-redis-resilience";
import { topic as queueIdempotency } from "./topics/queue-idempotency";
import { topic as redisCacheAsideStampede } from "./topics/redis-cache-aside-stampede";
import { topic as redisEvictionShared } from "./topics/redis-eviction-shared";
import { topic as bullmqRateLimiting } from "./topics/bullmq-rate-limiting";
import { topic as bullmqPerCustomerOrdering } from "./topics/bullmq-per-customer-ordering";
import { topic as hexagonalPortsAdapters } from "./topics/hexagonal-ports-adapters";
import { topic as authnAuthzOrg } from "./topics/authn-authz-org";
import { topic as tenantIsolation } from "./topics/tenant-isolation";
import { topic as hexagonalTesting } from "./topics/hexagonal-testing";
import { topic as appInfraBoundary } from "./topics/app-infra-boundary";
import { topic as latencyStill200 } from "./topics/latency-still-200";
import { topic as starTradeoffStory } from "./topics/star-tradeoff-story";
import { topic as awsCompute } from "./topics/aws-compute";
import { topic as awsNetworking } from "./topics/aws-networking";
import { topic as awsData } from "./topics/aws-data";
import { topic as awsMessaging } from "./topics/aws-messaging";
import { topic as awsSupportingServices } from "./topics/aws-supporting-services";
import { topic as awsConcepts } from "./topics/aws-concepts";
import { topic as reactComponentsProps } from "./topics/react-components-props";
import { topic as reactStateHooks } from "./topics/react-state-hooks";
import { topic as reactRenderingKeysMemo } from "./topics/react-rendering-keys-memo";
import { topic as reactDataFetchingForms } from "./topics/react-data-fetching-forms";
import { topic as nextAppRouterBasics } from "./topics/next-app-router-basics";
import { topic as accessibleInterfacesForms } from "./topics/accessible-interfaces-forms";
import { topic as clientStateApiRendering } from "./topics/client-state-api-rendering";
import { topic as cookiesCorsHttpCaching } from "./topics/cookies-cors-http-caching";

const TOPICS: PathTopic[] = [
  goSafeConcurrency,
  goConcurrencyParallelismGmp,
  goErrorsAcrossLayers,
  goHttpClient,
  goMemoryPprof,
  goGormSqlxPoolTx,
  nodeEventLoop,
  nestjsDiScopesLifecycle,
  nestjsRequestPipeline,
  nestjsDtoValidation,
  nestjsExpressVsFastify,
  pgSlowQueryExplain,
  pgPrismaPooling,
  pgTransactionsDeadlocks,
  pgMvccVacuum,
  pgOffsetVsCursor,
  pgExpandContract,
  bullmqRedisResilience,
  queueIdempotency,
  redisCacheAsideStampede,
  redisEvictionShared,
  bullmqRateLimiting,
  bullmqPerCustomerOrdering,
  hexagonalPortsAdapters,
  authnAuthzOrg,
  tenantIsolation,
  hexagonalTesting,
  appInfraBoundary,
  latencyStill200,
  starTradeoffStory,
  awsCompute,
  awsNetworking,
  awsData,
  awsMessaging,
  awsSupportingServices,
  awsConcepts,
  reactComponentsProps,
  reactStateHooks,
  reactRenderingKeysMemo,
  reactDataFetchingForms,
  nextAppRouterBasics,
  accessibleInterfacesForms,
  clientStateApiRendering,
  cookiesCorsHttpCaching,
];

const byId = new Map(TOPICS.map((topic) => [topic.id, topic]));

function assertCatalog() {
  const expected = PATH_MODULES.flatMap((module) => module.topicIds);
  for (const id of expected) {
    if (!byId.has(id)) throw new Error(`Missing path topic content: ${id}`);
  }
  for (const topic of TOPICS) {
    if (!expected.includes(topic.id)) {
      throw new Error(`Topic ${topic.id} is not listed in PATH_MODULES`);
    }
    if (topic.checklist.length < 3 || topic.checklist.length > 6) {
      throw new Error(`Topic ${topic.id} must have 3–6 checklist items`);
    }
    if (topic.status !== "draft" && topic.status !== "researched") {
      throw new Error(`Topic ${topic.id} has invalid content status`);
    }
    if (!topic.interviewQuestion.question.trim()) {
      throw new Error(`Topic ${topic.id} needs an interview question`);
    }
  }
}

assertCatalog();

export function listTopics(): PathTopic[] {
  return PATH_MODULES.flatMap((module) =>
    module.topicIds.map((id) => byId.get(id)!),
  );
}

export function getTopic(id: string): PathTopic {
  const topic = byId.get(id);
  if (!topic) throw new Error(`Unknown path topic: ${id}`);
  return topic;
}

export function topicHref(id: string) {
  return `/path/${id}`;
}
