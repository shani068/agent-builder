"use client";

import {
  addEdge,
  type Connection,
  type Edge,
  type OnEdgesChange,
  type Node,
  type OnNodesChange,
} from "@xyflow/react";
import { create } from "zustand";
import type { BuilderDefinition } from "@/modules/workflows/lib/schema";
import {
  canvasToBuilderDefinition,
  loadCanvasFromDraft,
  type SavedCanvas,
} from "@/modules/builder/lib/serialize";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";

type ToolEntry = { toolId: string; config: Record<string, unknown> };

type CanvasStore = {
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  selectedToolIndex: number | null;
  settingsOpen: boolean;
  memoryEnabled: boolean;
  limits: BuilderDefinition["limits"];
  bindings: unknown[];
  isDirty: boolean;
  init: (draftDefinition: unknown, canvas: unknown) => void;
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onConnect: (connection: Connection) => void;
  selectNode: (nodeId: string | null) => void;
  selectTool: (index: number | null) => void;
  setSettingsOpen: (open: boolean) => void;
  addTool: (toolId: string) => void;
  addCustomTool: () => void;
  removeTool: (index: number) => void;
  updateTool: (index: number, config: Record<string, unknown>) => void;
  toggleMemory: () => void;
  updateNodeData: (nodeId: string, data: Record<string, unknown>) => void;
  getDefinition: () => BuilderDefinition;
  getCanvas: () => { nodes: Node[]; edges: Edge[] };
  markClean: () => void;
};

function getAgentNode(nodes: Node[]) {
  return nodes.find((n) => n.type === "agent");
}

function updateAgentData(nodes: Node[], agentId: string, patch: Record<string, unknown>) {
  return nodes.map((node) =>
    node.id === agentId ? { ...node, data: { ...node.data, ...patch } } : node
  );
}

function canConnect(connection: Connection, nodes: Node[]) {
  const source = nodes.find((n) => n.id === connection.source);
  const target = nodes.find((n) => n.id === connection.target);
  if (!source || !target) return false;

  if (source.type === "start" && target.type === "agent") return true;
  if (source.type === "agent" && target.type === "end") return true;

  return false;
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  selectedToolIndex: null,
  settingsOpen: false,
  memoryEnabled: false,
  limits: { maxGraphSteps: 10, maxToolCalls: 5, timeoutMs: 60000 },
  bindings: [],
  isDirty: false,

  init(draftDefinition, canvas) {
    const draft = loadCanvasFromDraft(draftDefinition, canvas as SavedCanvas | null);
    set({
      ...draft,
      selectedNodeId: null,
      selectedToolIndex: null,
      settingsOpen: false,
      isDirty: false,
    });
  },

  onNodesChange(changes) {
    for (const change of changes.getByType("remove")) {
      const node = get().nodes.find((n) => n.id === change.id);
      if (node?.type === "start" || node?.type === "agent" || node?.type === "end") {
        changes.remove(change);
      }
    }

    set({
      nodes: changes.applyTo(get().nodes),
      // React Flow also sends "select" and "dimensions" changes, which are not real edits.
      isDirty: get().isDirty || changes.toArray().some((c) => c.type === "position" || c.type === "remove"),
    });
  },

  onEdgesChange(changes) {
    set({
      edges: changes.applyTo(get().edges),
      isDirty: get().isDirty || changes.getByType("remove").length > 0,
    });
  },

  onConnect(connection) {
    if (!canConnect(connection, get().nodes)) return;
    if (get().edges.some((edge) => edge.source === connection.source && edge.target === connection.target)) return;

    set({
      edges: addEdge({ ...connection, animated: true }, get().edges),
      isDirty: true,
    });
  },

  // Clicking a node selects it and opens the settings drawer.
  selectNode(nodeId) {
    set({
      selectedNodeId: nodeId,
      selectedToolIndex: null,
      settingsOpen: nodeId !== null ? true : get().settingsOpen,
    });
  },

  // Clicking a custom tool badge opens its settings.
  selectTool(index) {
    set({
      selectedNodeId: getAgentNode(get().nodes)?.id ?? null,
      selectedToolIndex: index,
      settingsOpen: index !== null ? true : get().settingsOpen,
    });
  },

  setSettingsOpen(open) {
    set({ settingsOpen: open });
  },

  addTool(toolId) {
    const agentNode = getAgentNode(get().nodes);
    if (!agentNode) return;

    const tools = (agentNode.data.tools as ToolEntry[]) ?? [];
    if (tools.some((t) => t.toolId === toolId)) return;

    const nextTools = [...tools, { toolId, config: {} }];
    set({
      nodes: updateAgentData(get().nodes, agentNode.id, { tools: nextTools }),
      isDirty: true,
    });
  },

  addCustomTool() {
    const agentNode = getAgentNode(get().nodes);
    if (!agentNode) return;

    const toolId = `custom-${crypto.randomUUID()}`;
    const config = defaultCustomToolConfig();
    const tools = (agentNode.data.tools as ToolEntry[]) ?? [];
    const baseName = config.name;
    let suffix = 2;
    while (tools.some((tool) => tool.config.name === config.name)) config.name = `${baseName} ${suffix++}`;
    const nextTools = [...tools, { toolId, config }];

    set({
      nodes: updateAgentData(get().nodes, agentNode.id, { tools: nextTools }),
      selectedNodeId: agentNode.id,
      selectedToolIndex: nextTools.length - 1,
      settingsOpen: true,
      isDirty: true,
    });
  },

  removeTool(index) {
    const agentNode = getAgentNode(get().nodes);
    if (!agentNode) return;

    const tools = (agentNode.data.tools as ToolEntry[]) ?? [];
    const nextTools = tools.filter((_, i) => i !== index);

    set({
      nodes: updateAgentData(get().nodes, agentNode.id, { tools: nextTools }),
      selectedToolIndex: null,
      isDirty: true,
    });
  },

  updateTool(index, config) {
    const agentNode = getAgentNode(get().nodes);
    if (!agentNode) return;

    const tools = (agentNode.data.tools as ToolEntry[]) ?? [];
    const nextTools = tools.map((t, i) =>
      i === index ? { ...t, config, toolId: t.toolId } : t
    );

    set({
      nodes: updateAgentData(get().nodes, agentNode.id, { tools: nextTools }),
      isDirty: true,
    });
  },

  toggleMemory() {
    const next = !get().memoryEnabled;
    const agentNode = getAgentNode(get().nodes);

    set({
      memoryEnabled: next,
      nodes: agentNode
        ? updateAgentData(get().nodes, agentNode.id, { memoryEnabled: next })
        : get().nodes,
      isDirty: true,
    });
  },

  updateNodeData(nodeId, data) {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...data } } : node
      ),
      isDirty: true,
    });
  },

  getDefinition() {
    const { nodes, edges, memoryEnabled, limits, bindings } = get();
    return canvasToBuilderDefinition(nodes, edges, { memoryEnabled, limits, bindings });
  },

  getCanvas() {
    const { nodes, edges } = get();
    return { nodes, edges };
  },

  markClean() {
    set({ isDirty: false });
  },
}));
