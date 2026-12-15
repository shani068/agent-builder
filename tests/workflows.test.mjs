import { expect, test } from "bun:test";
import { defaultDefinition } from "@/lib/definition";
import { agentTemplates, getTemplate } from "@/lib/templates";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { defaultCustomToolConfig, customToolSchema, toToolName } from "@/modules/builder/lib/custom-tool";
import { builderDefinitionSchema, defaultBuilderDefinition } from "@/modules/workflows/lib/schema";
import { loadBuilderDefinition } from "@/modules/workflows/lib/migrate-v1";
import { validateGraph } from "@/modules/runtime/lib/validate-graph";

const store = useCanvasStore.getState();
for (const template of agentTemplates) {
  test(`template round trip: ${template.id}`, () => {
    const source = getTemplate(template.id).definition();
    store.init(source, null);
    const def = store.getDefinition();
    validateGraph(def);
    expect(def.memory).toEqual(source.memory);
    expect(def.limits).toMatchObject(source.limits);
    expect(def.nodes[1].config.tools).toEqual(source.tools);
    store.init(JSON.parse(JSON.stringify(def)), store.getCanvas());
    expect(store.getDefinition()).toEqual(def);
  });
}

test("legacy custom model, GitHub defaults, instructions and memory survive migration", () => {
  const old = defaultDefinition();
  old.model.modelId = "custom-model";
  old.github = { owner: "a", repo: "b", defaultPrNumber: "12" };
  old.memory.enabled = true;
  const draft = loadBuilderDefinition(old);
  expect(draft.nodes[1].config).toMatchObject({ modelId: "custom-model", github: old.github });
  expect(draft.memory.enabled).toBe(true);
  expect(() => loadBuilderDefinition({ schemaVersion: 3 })).toThrow();
});

test("editor preserves disconnected drafts, positions and bindings without stale node data", () => {
  const draft = defaultBuilderDefinition();
  draft.bindings = [{ name: "input" }];
  draft.edges = [];
  const canvas = { nodes: [{ type: "agent", id: "agent", position: { x: 17, y: 28 }, data: { label: "old" } }] };
  store.init(draft, canvas);
  expect(store.getCanvas().nodes[1].position).toEqual({ x: 17, y: 28 });
  expect(store.getDefinition()).toEqual(draft);
  expect(() => validateGraph(draft)).toThrow();
  store.onConnect({source:"start",target:"end"});
  expect(store.getDefinition().edges).toHaveLength(0);
  for (const edge of defaultBuilderDefinition().edges) {
    store.onConnect(edge);
    store.onConnect({...edge, targetHandle:"other"});
  }
  expect(store.getDefinition().edges).toHaveLength(2);
  validateGraph(store.getDefinition());
});

test("builder tools, editing, selection, dirty state and memory", () => {
  store.init(defaultBuilderDefinition(), null);
  store.addTool("calculator");
  store.addTool("calculator");
  store.addCustomTool();
  store.addCustomTool();
  const config = store.getDefinition().nodes[1].config;
  expect(config.tools).toHaveLength(3);
  expect(config.tools[1].config.name).not.toBe(config.tools[2].config.name);
  store.updateTool(1, {...defaultCustomToolConfig(), name:"Changed"});
  store.removeTool(2);
  store.selectTool(1);
  expect(useCanvasStore.getState().selectedNodeId).toBe("agent");
  expect(store.getDefinition().nodes[1].config.tools[1].config.name).toBe("Changed");
  store.toggleMemory();
  expect(store.getDefinition().memory.enabled).toBe(true);
  expect(useCanvasStore.getState().isDirty).toBe(true);
  store.markClean();
  expect(useCanvasStore.getState().isDirty).toBe(false);
});

test("invalid limits, model, tools and duplicate IDs are rejected", () => {
  for (const change of [
    d => d.limits.maxGraphSteps = 0, d => d.limits.maxToolCalls = 51,
    d => d.limits.timeoutMs = 999, d => d.nodes[1].config.modelId = " ",
    d => d.nodes[1].config.instructions = "x".repeat(20001),
    d => d.nodes[1].config.tools = [{toolId:"unknown"}],
    d => d.nodes[1].config.tools = [{toolId:"weather"}, {toolId:"weather"}],
    d => d.nodes[2].id = "agent",
  ]) {
    const d = defaultBuilderDefinition();
    change(d);
    expect(builderDefinitionSchema.safeParse(d).success).toBe(false);
  }
});

test("a cycle, missing edge, invalid entry or extra outgoing edge cannot run", () => {
  for (const change of [
    d => d.edges.pop(), d => d.entryNodeId = "agent", d => d.edges[1].target = "start",
    d => d.edges.push({id:"third",source:"start",target:"end"}), d => d.nodes.pop()
  ]) {
    const d = defaultBuilderDefinition();
    change(d);
    expect(() => validateGraph(d)).toThrow();
  }
});

test("custom tool names, parameters, headers and methods are validated", () => {
  expect(toToolName(" My Weather Tool! ")).toBe("my_weather_tool");
  const base = defaultCustomToolConfig();
  expect(customToolSchema.safeParse(base).success).toBe(true);
  for (const patch of [{method:"CONNECT"}, {timeoutMs:-1}, {url:"file:///example"},
    {headers:[{key:"Host",value:"example.com"}]}, {parameters:[...base.parameters,...base.parameters]}]) {
    expect(customToolSchema.safeParse({...base,...patch}).success).toBe(false);
  }
});
