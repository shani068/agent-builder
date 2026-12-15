import type { Edge, Node } from "@xyflow/react";
import { loadBuilderDefinition } from "@/modules/workflows/lib/migrate-v1";
import { defaultBuilderDefinition, type BuilderDefinition } from "@/modules/workflows/lib/schema";

export type SavedCanvas = {
  nodes: Node[];
  edges: Edge[];
};

const DEFAULT_POSITIONS = {
  start: { x: 280, y: 40 },
  agent: { x: 280, y: 180 },
  end: { x: 280, y: 340 },
};

function builderNodeToFlowNode(
  builder: BuilderDefinition,
  nodeId: string,
  position: { x: number; y: number }
): Node | null {
  const node = builder.nodes.find((n) => n.id === nodeId);
  if (!node) return null;

  if (node.type === "start") {
    return {
      id: node.id,
      type: "start",
      position,
      data: { label: node.label ?? "Start" },
    };
  }

  if (node.type === "end") {
    return {
      id: node.id,
      type: "end",
      position,
      data: { label: node.label ?? "End" },
    };
  }

  if (node.type === "agent") {
    const config = node.config;
    return {
      id: node.id,
      type: "agent",
      position,
      data: {
        label: config.label,
        instructions: config.instructions,
        modelId: config.modelId,
        tools: config.tools,
        github: config.github ?? { owner: "", repo: "", defaultPrNumber: "" },
        memoryEnabled: builder.memory.enabled,
      },
    };
  }

  return null;
}

function definitionToCanvas(
  definition: BuilderDefinition,
  savedCanvas: SavedCanvas | null
) {
  const nodes: Node[] = [];
  for (const node of definition.nodes) {
    const saved = Array.isArray(savedCanvas?.nodes)
      ? savedCanvas.nodes.find((item) => item?.id === node.id && item.type === node.type)
      : undefined;
    const pos = saved?.position;
    const position = pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)
      ? pos
      : DEFAULT_POSITIONS[node.type];
    const flowNode = builderNodeToFlowNode(definition, node.id, position);
    if (flowNode) nodes.push(flowNode);
  }

  const edges: Edge[] = definition.edges.map((edge) => {
    const saved = Array.isArray(savedCanvas?.edges)
      ? savedCanvas.edges.find((item) => item?.id === edge.id)
      : undefined;
    return { ...edge, sourceHandle: saved?.sourceHandle, targetHandle: saved?.targetHandle, animated: true };
  });

  return { nodes, edges };
}

export function canvasToBuilderDefinition(
  nodes: Node[],
  edges: Edge[],
  opts?: { memoryEnabled?: boolean; limits?: BuilderDefinition["limits"]; bindings?: unknown[] }
): BuilderDefinition {
  const base = defaultBuilderDefinition();
  const memoryEnabled = opts?.memoryEnabled;
  const limits = opts?.limits ?? base.limits;
  const defaultAgent = base.nodes.find((n) => n.type === "agent")!;
  const defaultConfig = defaultAgent.type === "agent" ? defaultAgent.config : null;

  const startNode = nodes.find((n) => n.type === "start");
  const agentFlowNode = nodes.find((n) => n.type === "agent");
  const endNode = nodes.find((n) => n.type === "end");

  const agentConfig = {
    label: (agentFlowNode?.data.label as string) ?? defaultConfig?.label ?? "Main agent",
    instructions:
      (agentFlowNode?.data.instructions as string) ??
      defaultConfig?.instructions ??
      "You are a helpful assistant.",
    modelId:
      (agentFlowNode?.data.modelId as string) ?? defaultConfig?.modelId ?? "gpt-4o-mini",
    tools: (agentFlowNode?.data.tools as { toolId: string; config: Record<string, unknown> }[]) ??
      defaultConfig?.tools ??
      [],
    github: (agentFlowNode?.data.github as {
      owner: string;
      repo: string;
      defaultPrNumber: string;
    }) ??
      defaultConfig?.github ?? { owner: "", repo: "", defaultPrNumber: "" },
  };

  const builderNodes: BuilderDefinition["nodes"] = [
    {
      id: startNode?.id ?? "start",
      type: "start",
      label: (startNode?.data.label as string) ?? "Start",
    },
    { id: agentFlowNode?.id ?? "agent", type: "agent", config: agentConfig },
    {
      id: endNode?.id ?? "end",
      type: "end",
      label: (endNode?.data.label as string) ?? "End",
    },
  ];

  const ids = new Set(builderNodes.map((node) => node.id));
  const builderEdges = edges
    .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
    .map(({ id, source, target }) => ({ id, source, target }));

  const memoryFromNode = agentFlowNode?.data.memoryEnabled as boolean | undefined;

  return {
    schemaVersion: 2,
    entryNodeId: startNode?.id ?? "start",
    nodes: builderNodes,
    edges: builderEdges,
    memory: { enabled: memoryEnabled ?? memoryFromNode ?? base.memory.enabled },
    limits,
    bindings: opts?.bindings ?? [],
  };
}

export function loadCanvasFromDraft(
  draftDefinition: unknown,
  savedCanvas: SavedCanvas | null
) {
  const builder = loadBuilderDefinition(draftDefinition);
  return {
    ...definitionToCanvas(builder, savedCanvas),
    limits: builder.limits,
    memoryEnabled: builder.memory.enabled,
    bindings: builder.bindings,
  };
}
