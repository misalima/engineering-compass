export type ProjectCheckpoint = {
  id: string;
  title: string;
  anchors: string[];
  serviceAnchor?: boolean;
  when: string;
  project: {
    title: string;
    brief: string;
    start: string;
    grow: string;
    verify: string[];
  };
  bases: { code: string; scope: string }[];
  ideas: { title: string; angle: string }[];
};

/** Optional editorial suggestions; never career requirements or automatic assessments. */
export const PROJECT_CHECKPOINTS: ProjectCheckpoint[] = [
  {
    id: "first-cli",
    title: "Build your first CLI",
    anchors: ["topic.collections"],
    when: "Once you can use functions, basic collections and file input/output in your chosen language. You do not need to finish every algorithm first.",
    project: {
      title: "An expense tracker in the terminal",
      brief:
        "Record expenses, list them and show totals by category. Keep the problem small enough to explain every part.",
      start:
        "Start with adding and listing expenses in memory; then save and reload a local JSON or CSV file.",
      grow: "Keep this project. Its rules and sample data can become the backend of your first API later.",
      verify: [
        "Reject invalid amounts and missing categories.",
        "Restart the program and recover saved expenses.",
        "Test a category total, including an empty collection.",
      ],
    },
    bases: [
      {
        code: "topic.problem-solving",
        scope: "Functions, inputs and observable results.",
      },
      {
        code: "topic.collections",
        scope: "Basic lists/maps, without requiring all search algorithms.",
      },
      { code: "topic.debugging", scope: "File I/O and failure handling." },
      {
        code: "topic.git-changes",
        scope: "Small commits and reviewing changes.",
      },
    ],
    ideas: [
      {
        title: "How I chose the collections for my CLI",
        angle:
          "Show a concrete lookup or total, compare two representations, and explain the trade-off.",
      },
      {
        title: "What happens when my data file is missing or invalid?",
        angle:
          "Demonstrate a failure, your error handling, and a test that protects the behavior.",
      },
    ],
  },
  {
    id: "first-api",
    title: "Start your first persistent API",
    anchors: ["topic.api-contracts"],
    serviceAnchor: true,
    when: "After a basic handler and request validation make sense. Add persistence when you can read and write simple SQL; advanced isolation can wait.",
    project: {
      title: "Turn the expense tracker into an API",
      brief:
        "Expose a small HTTP API for creating and listing expenses, backed by a relational database. Reuse the CLI's rules where useful.",
      start:
        "Deliver one vertical slice: POST an expense, validate it, store it, then retrieve it through GET.",
      grow: "Add category filters, explicit error responses, and ownership checks before using private user data. An existing personal API is an equally valid starting point.",
      verify: [
        "Document a valid request and response, plus one validation error.",
        "Confirm stored expenses survive an application restart.",
        "Exercise the endpoint and database together in an integration test.",
      ],
    },
    bases: [
      {
        code: "topic.http-basics",
        scope: "Methods, status codes and JSON representations.",
      },
      {
        code: "topic.api-contracts",
        scope: "A small request/response contract and safe errors.",
      },
      { code: "topic.sql-queries", scope: "Parameterized reads and writes." },
      {
        code: "topic.input-security",
        scope: "Input boundaries and secrets hygiene.",
      },
    ],
    ideas: [
      {
        title: "The path of a request from HTTP to the database",
        angle:
          "Trace one request, showing validation, the rule, persistence and the response.",
      },
      {
        title: "The API error contract I wish I had defined earlier",
        angle:
          "Compare a vague failure with a useful, safe validation response and its test.",
      },
    ],
  },
  {
    id: "consistent-writes",
    title: "Make a multi-step change reliable",
    anchors: ["topic.transactions"],
    when: "When an operation needs multiple writes to preserve one rule. Start with atomicity and rollback, not every isolation anomaly.",
    project: {
      title: "Add transfers with rollback",
      brief:
        "Extend the same application with accounts and transfers. The debit and credit must either both persist or neither persist.",
      start:
        "Describe the invariant, implement the two writes in one transaction, and reproduce a failure between them.",
      grow: "Add integration tests for success and rollback. Investigate concurrent transfers only after the basic atomic operation works.",
      verify: [
        "A successful transfer preserves the combined balance.",
        "A forced second-write failure leaves both original balances intact.",
        "Reject invalid amounts and verify account access before applying a transfer.",
      ],
    },
    bases: [
      {
        code: "topic.transactions",
        scope: "Atomicity boundaries, commit and rollback.",
      },
      {
        code: "topic.relational-modeling",
        scope: "Constraints and the invariant being preserved.",
      },
      {
        code: "topic.test-integration",
        scope: "Real database state and failure-path tests.",
      },
      {
        code: "topic.access-control",
        scope: "Ownership of the accounts involved.",
      },
    ],
    ideas: [
      {
        title: "The bug a transaction prevented in my application",
        angle:
          "Show the partial-write failure, the invariant it breaks, and the rollback test.",
      },
      {
        title: "What my rollback test proves — and what it does not",
        angle:
          "Separate atomicity from concurrency/isolation guarantees using your own example.",
      },
    ],
  },
  {
    id: "operate-api",
    title: "Publish and observe your API",
    anchors: [
      "topic.continuous-delivery",
      "topic.structured-logs",
      "topic.service-telemetry",
    ],
    when: "When a small API can be built and tested repeatably. Start with one deployment and useful logs; Docker and distributed infrastructure are not mandatory.",
    project: {
      title: "Run the same API outside your machine",
      brief:
        "Publish a small version, verify its health, and follow a request through its logs. Learn how to recover from a failed change.",
      start:
        "Automate checks, configure the environment and database migration, and deploy one working endpoint.",
      grow: "Add request correlation and a small dashboard when useful. Reproduce a controlled application failure and investigate it using your own signals.",
      verify: [
        "Build and tests run before deployment.",
        "A request can be correlated with useful logs that exclude credentials.",
        "Document a compatible recovery/rollback procedure; consider database changes separately.",
      ],
    },
    bases: [
      {
        code: "topic.continuous-delivery",
        scope: "Repeatable checks, configuration and compatible rollback.",
      },
      {
        code: "topic.database-evolution",
        scope: "Versioned migrations when the application uses a database.",
      },
      {
        code: "topic.structured-logs",
        scope: "Useful fields, levels, correlation and redaction.",
      },
      {
        code: "topic.processes",
        scope: "Runtime configuration and basic diagnosis.",
      },
    ],
    ideas: [
      {
        title: "How I traced a production-like failure with logs",
        angle:
          "Walk through the symptom, the request identifier, the evidence and the fix.",
      },
      {
        title: "Deploying application code did not migrate my database",
        angle:
          "Explain how you verify environment, migration state and deployment compatibility.",
      },
    ],
  },
  {
    id: "deploy-aws",
    title: "Take your API to AWS",
    anchors: ["topic.cloud-networking"],
    when: "Once a small API works locally and you understand temporary IAM credentials, network exposure and cost controls. Study only the deployment option you choose first; the whole cloud topic is not a prerequisite.",
    project: {
      title: "Deploy the expense API on AWS",
      brief:
        "Reuse your existing API. Compare EC2, ECS/Fargate and Lambda + API Gateway, then deploy one small endpoint using one approach.",
      start:
        "Secure account access, choose a region, estimate costs and set budget alerts. Draw the request path and allow only the required network access. Budget alerts are notifications, not a spending cap.",
      grow: "Add RDS for PostgreSQL when persistence is needed, S3 for private attachments, and CloudWatch logs. Later reproduce the infrastructure with CloudFormation. You can design these extensions before provisioning them.",
      verify: [
        "Explain why you chose one compute option; do not deploy all three just to tick boxes.",
        "Use a workload role, keep secrets out of the image, and find one request in CloudWatch Logs.",
        "Record resource costs and a cleanup checklist, including databases, storage, logs and networking resources.",
      ],
    },
    bases: [
      { code: "topic.cloud-networking", scope: "Account access, IAM, VPC and one compute option." },
      { code: "topic.continuous-delivery", scope: "A repeatable build, runtime configuration and recovery." },
      { code: "topic.structured-logs", scope: "Request identifiers and secret redaction." },
    ],
    ideas: [
      {
        title: "Why I chose EC2, Fargate or Lambda for my first AWS API",
        angle: "Compare operational work, runtime constraints and costs against the needs of your small application.",
      },
      {
        title: "The AWS resources I almost forgot to delete",
        angle: "Explain your resource inventory, budget notifications and cleanup verification using your own experiment or design.",
      },
    ],
  },
  {
    id: "evaluate-ai",
    title: "Add and evaluate a small AI feature",
    anchors: ["topic.ai-evaluation", "topic.model-integration"],
    when: "After a model call, JSON/error handling and data boundaries make sense. Write evaluation cases alongside the first version; do not wait for agents or RAG.",
    project: {
      title: "Suggest categories for expenses",
      brief:
        "Extend the same application with optional model-assisted categorization. Use synthetic examples while learning and compare against simple rules.",
      start:
        "Create a small representative set of descriptions and expected categories, then validate a structured category response from one model.",
      grow: "Compare rules and model suggestions on the same cases. Track failures, usage and cost, and allow the person to review or override a suggestion.",
      verify: [
        "Invalid model output and timeouts have explicit behavior.",
        "Compare results on the same cases, including ambiguous descriptions.",
        "Keep a review/override path and record the limits of your evaluation.",
      ],
    },
    bases: [
      {
        code: "topic.model-integration",
        scope: "Model calls, output validation and errors in one language.",
      },
      {
        code: "topic.ai-evaluation",
        scope: "Representative cases, criteria and comparison.",
      },
      {
        code: "topic.responsible-ai",
        scope: "Data boundaries and human oversight.",
      },
      {
        code: "topic.model-operations",
        scope: "Usage, cost and bounded failures.",
      },
    ],
    ideas: [
      {
        title: "Rules or a model? What my categorization examples showed",
        angle:
          "Compare the same cases, discuss mistakes and explain why a model may or may not be worthwhile.",
      },
      {
        title: "A valid JSON response is not necessarily a correct answer",
        angle:
          "Show a structurally valid but wrong category, then explain the evaluation and review needed.",
      },
    ],
  },
];

export const CHECKPOINT_BY_ID = new Map(
  PROJECT_CHECKPOINTS.map((c) => [c.id, c]),
);
export function checkpointPlacements(
  codes: Iterable<string>,
  primaryStack: string,
) {
  const visible = new Set(codes);
  const service = (
    {
      go: "topic.go-services",
      typescript: "topic.node-services",
      python: "topic.python-services",
    } as Record<string, string>
  )[primaryStack];
  return PROJECT_CHECKPOINTS.flatMap((checkpoint) => {
    const anchors =
      checkpoint.serviceAnchor && service
        ? [service, ...checkpoint.anchors]
        : checkpoint.anchors;
    const anchor = anchors.find((code) => visible.has(code));
    return anchor ? [{ id: checkpoint.id, anchor }] : [];
  });
}
