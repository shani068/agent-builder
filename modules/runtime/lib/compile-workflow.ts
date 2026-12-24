import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { BuilderDefinition } from "@/modules/workflows/lib/schema";
import { runAgentNode } from "./run-agent-node";
import type { RunEvent } from "./run-agent";
import { validateGraph } from "./validate-graph";

const WorkflowState = Annotation.Root({
  userMessage: Annotation<string>,
  history: Annotation<{ role: string; content: string }[]>,
  output: Annotation<string>,
});

type WorkflowContext = {
  userId: string;
  signal: AbortSignal;
  onEvent: (event: RunEvent) => void;
};

export function compileWorkflow(def: BuilderDefinition, ctx: WorkflowContext) {
  validateGraph(def);

  const builder = new StateGraph<
    typeof WorkflowState,
    typeof WorkflowState.State,
    typeof WorkflowState.Update,
    string
  >(WorkflowState);

  for (const node of def.nodes) {
    if (node.type === "start") {
      builder.addNode(node.id, async (state) => ({ userMessage: state.userMessage }));
    }

    if (node.type === "agent") {
      builder.addNode(node.id, async (state) => {
        const text = await runAgentNode({
          config: node.config,
          history: state.history ?? [],
          userMessage: state.userMessage,
          userId: ctx.userId,
          maxToolCalls: def.limits.maxToolCalls,
          signal: ctx.signal,
          onEvent: ctx.onEvent,
        });

        return { output: text };
      });
    }

    if (node.type === "end") {
      builder.addNode(node.id, async (state) => ({
        output: state.output ?? "",
      }));
    }
  }

  for (const edge of def.edges) {
    builder.addEdge(edge.source, edge.target);
  }

  const startNode = def.nodes.find((n) => n.type === "start")!;
  const endNode = def.nodes.find((n) => n.type === "end")!;

  builder.addEdge(START, startNode.id);
  builder.addEdge(endNode.id, END);

  return builder.compile();
}
