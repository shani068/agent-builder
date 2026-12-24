import { z } from "zod";
import { customToolSchema, toToolName } from "@/modules/builder/lib/custom-tool";
import { toolsCatalog } from "@/modules/builder/lib/tools-catalog";

const WORKFLOW_LIMITS = {
  instructions: 20000,
  maxToolCalls: 50,
  timeoutMs: 600000,
};

const toolConfigSchema = z.object({
  toolId: z.string().min(1).max(128),
  config: z.record(z.string(), z.unknown()).default({}),
}).refine(({ toolId, config }) =>
  toolId.startsWith("custom-")
    ? customToolSchema.safeParse(config).success
    : config.type !== "custom" && toolsCatalog.some((tool) => tool.id === toolId),
  "Unknown tool or invalid custom tool configuration",
);

const githubConfigSchema = z.object({
  owner: z.string(),
  repo: z.string(),
  defaultPrNumber: z.string(),
});

const agentNodeConfigSchema = z.object({
  label: z.string().default("Main agent"),
  instructions: z.string().max(WORKFLOW_LIMITS.instructions),
  modelId: z.string().trim().min(1).max(128),
  tools: z.array(toolConfigSchema).max(64).refine((tools) => {
    const names = tools.map(({ toolId, config }) =>
      config.type === "custom" ? toToolName(String(config.name)) : toolId);
    return new Set(names).size === names.length &&
      new Set(tools.map(({ toolId }) => toolId)).size === tools.length;
  }, "Each tool needs a unique name").default([]),
  github: githubConfigSchema.optional(),
});

export type AgentNodeConfig = z.infer<typeof agentNodeConfigSchema>;

const builderNodeSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1).max(128),
    type: z.literal("start"),
    label: z.string().optional(),
  }),
  z.object({
    id: z.string().min(1).max(128),
    type: z.literal("agent"),
    config: agentNodeConfigSchema,
  }),
  z.object({
    id: z.string().min(1).max(128),
    type: z.literal("end"),
    label: z.string().optional(),
  }),
]);

const executionEdgeSchema = z.object({
  id: z.string().min(1).max(128),
  source: z.string(),
  target: z.string(),
});

const memorySchema = z.object({ enabled: z.boolean() });
const limitsSchema = z.object({
  maxToolCalls: z.number().int().min(0).max(WORKFLOW_LIMITS.maxToolCalls),
  timeoutMs: z.number().int().min(1000).max(WORKFLOW_LIMITS.timeoutMs),
});

export const legacyDefinitionSchema = z.object({
  schemaVersion: z.literal(1),
  instructions: agentNodeConfigSchema.shape.instructions,
  model: z.object({ provider: z.literal("openai"), modelId: agentNodeConfigSchema.shape.modelId }),
  tools: agentNodeConfigSchema.shape.tools.unwrap(),
  memory: memorySchema,
  limits: limitsSchema,
  github: githubConfigSchema.optional(),
});

export const builderDefinitionSchema = z.object({
  schemaVersion: z.literal(2),
  entryNodeId: z.string(),
  nodes: z.array(builderNodeSchema).length(3).refine((nodes) =>
    new Set(nodes.map((node) => node.id)).size === 3 &&
    new Set(nodes.map((node) => node.type)).size === 3,
    "Use one Start, one Agent and one End with unique IDs"),
  edges: z.array(executionEdgeSchema).max(2),
  memory: memorySchema,
  limits: limitsSchema.extend({ maxGraphSteps: z.number().int().positive() }),
  bindings: z.array(z.unknown()).default([]),
});

export type BuilderDefinition = z.infer<typeof builderDefinitionSchema>;

export function defaultBuilderDefinition(
  partial?: Partial<AgentNodeConfig>
): BuilderDefinition {
  const agentConfig: AgentNodeConfig = {
    label: partial?.label ?? "Main agent",
    instructions: partial?.instructions ?? "You are a helpful assistant.",
    modelId: partial?.modelId ?? "gpt-4o-mini",
    tools: partial?.tools ?? [],
    github: partial?.github ?? { owner: "", repo: "", defaultPrNumber: "" },
  };

  return {
    schemaVersion: 2,
    entryNodeId: "start",
    nodes: [
      { id: "start", type: "start", label: "Start" },
      { id: "agent", type: "agent", config: agentConfig },
      { id: "end", type: "end", label: "End" },
    ],
    edges: [
      { id: "e-start-agent", source: "start", target: "agent" },
      { id: "e-agent-end", source: "agent", target: "end" },
    ],
    memory: { enabled: false },
    limits: { maxGraphSteps: 10, maxToolCalls: 5, timeoutMs: 60000 },
    bindings: [],
  };
}
