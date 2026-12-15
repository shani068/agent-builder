import type { BuilderDefinition } from "@/modules/workflows/lib/schema";

// The editor supports one Start → Agent → End path. Disconnected drafts can
// still be saved, but they must never run with implicit or extra connections.
export function validateGraph(def: BuilderDefinition) {
  const start = def.nodes.find((node) => node.type === "start");
  const agent = def.nodes.find((node) => node.type === "agent");
  const end = def.nodes.find((node) => node.type === "end");
  if (!start || !agent || !end || def.nodes.length !== 3) {
    throw new Error("Workflow needs one Start, one Agent and one End node.");
  }
  const ids = new Set(def.nodes.map((node) => node.id));
  if (ids.size !== 3 || ids.has("__start__") || ids.has("__end__") || def.entryNodeId !== start.id) {
    throw new Error("Invalid workflow node IDs or entry point.");
  }
  const connected = (from: string, to: string) =>
    def.edges.some((edge) => edge.source === from && edge.target === to);
  if (def.edges.length !== 2 || !connected(start.id, agent.id) || !connected(agent.id, end.id)) {
    throw new Error("Connect Start to Agent and Agent to End before testing.");
  }
}
