import { defaultDefinition, type AgentDefinition } from "@/lib/definition";

type AgentConfig = Pick<AgentDefinition, "instructions" | "tools" | "github"> & {
  label: string;
  modelId: string;
};

export type BuilderDefinition = {
  schemaVersion: 2;
  entryNodeId: string;
  nodes: (
    | { id: string; type: "start" | "end"; label?: string }
    | { id: string; type: "agent"; config: AgentConfig }
  )[];
  edges: { id: string; source: string; target: string }[];
  memory: AgentDefinition["memory"];
  limits: AgentDefinition["limits"] & { maxGraphSteps: number };
  bindings: unknown[];
};

// The canvas uses a graph, while the agent actions persist a single agent draft.
export function defaultBuilderDefinition(draft = defaultDefinition()): BuilderDefinition {
  return {
    schemaVersion: 2,
    entryNodeId: "start",
    nodes: [
      { id: "start", type: "start" },
      {
        id: "agent",
        type: "agent",
        config: {
          label: "Main agent",
          modelId: draft.model.modelId,
          instructions: draft.instructions,
          tools: draft.tools,
          github: draft.github,
        },
      },
      { id: "end", type: "end" },
    ],
    edges: [
      { id: "e-start-agent", source: "start", target: "agent" },
      { id: "e-agent-end", source: "agent", target: "end" },
    ],
    memory: draft.memory,
    limits: { maxGraphSteps: 10, ...draft.limits },
    bindings: [],
  };
}

export function toAgentDefinition(builder: BuilderDefinition): AgentDefinition {
  const agent = builder.nodes.find((node) => node.type === "agent");
  if (!agent) throw new Error("Missing agent node.");
  const { instructions, modelId, tools, github } = agent.config;
  const { maxToolCalls, timeoutMs } = builder.limits;
  return {
    schemaVersion: 1,
    instructions,
    model: { provider: "openai", modelId },
    tools,
    github,
    memory: builder.memory,
    limits: { maxToolCalls, timeoutMs },
  };
}
