import { afterAll, expect, mock, spyOn, test } from "bun:test";
import * as network from "@/modules/tool/lib/public-http";
import { AIMessageChunk } from "@langchain/core/messages";
import { defaultBuilderDefinition } from "@/modules/workflows/lib/schema";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import { toolsCatalog, getToolIcon, getToolLabel } from "@/modules/builder/lib/tools-catalog";

const original = process.env.OPENAI_API_KEY;
process.env.OPENAI_API_KEY = "local-test";
afterAll(() => {
  if (original === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = original;
});

let seen;
mock.module("@langchain/openai", () => ({
  ChatOpenAI: class {
    bindTools() { return this; }
    async *stream(messages, {signal}) {
      signal.throwIfAborted();
      seen = messages.map(m => m.content);
      if (seen.at(-1) === "repeat write") {
        yield new AIMessageChunk({
          content: "",
          tool_calls: ["a", "b"].map(id => ({name: "my_custom_tool", id, args: {query: "fixture"}})),
        });
      } else if (seen.at(-1) === "oversized") {
        yield new AIMessageChunk({content:"x".repeat(32001)});
      } else if (seen.at(-1) === "truncated") {
        yield new AIMessageChunk({content:"partial",response_metadata:{finish_reason:"length"}});
      } else if (seen.at(-1) === "calculate") {
        yield new AIMessageChunk({
          content:"",
          tool_calls:[{name:"calculator",id:"calc",args:{expression:"12*8"}}]
        });
      } else {
        yield new AIMessageChunk({content:"answer "});
        yield new AIMessageChunk({content:seen.at(-1)});
      }
    }
  },
}));
mock.module("@/modules/tool/lib/github/token", () => ({getGithubToken:async()=>null}));
const { runAgentStream } = await import("@/modules/runtime/lib/run-agent");
const { getToolsForAgent } = await import("@/modules/tool/lib/registry");
const history = [{role:"user",content:"old question"},{role:"assistant",content:"old reply"}];
const run = (def, text, events = [], signal = new AbortController().signal) =>
  runAgentStream(def,history,text,"owner",event=>events.push(event),signal);

test("workflow includes history only when memory is enabled",async()=>{
  const def = defaultBuilderDefinition();
  expect(await run(def,"new")).toBe("answer new");
  expect(seen).not.toContain("old question");
  def.memory.enabled = true;
  await run(def,"follow-up");
  expect(seen.slice(1)).toEqual(["old question","old reply","follow-up"]);
});

test("real LangGraph and calculator send ordered tool and reply events",async()=>{
  const def = defaultBuilderDefinition({tools:[{toolId:"calculator",config:{}}]});
  const events = [];
  expect(await run(def,"calculate",events)).toBe("answer 96");
  expect(events.map(e=>e.type)).toEqual(["tool_started","tool_completed","text_delta","text_delta"]);
  expect(events[1].output).toBe("96");
  def.limits.maxToolCalls = 0;
  await expect(run(def,"calculate")).rejects.toThrow();
});

test("graph step budget and aborted requests stop execution", async()=>{
  const def = defaultBuilderDefinition();
  def.limits.maxGraphSteps = 1;
  await expect(run(def,"new")).rejects.toThrow();
  await expect(run(defaultBuilderDefinition(),"new",[],AbortSignal.abort())).rejects.toThrow();
});

test("registry resolves the catalog and custom tools with unique names", async()=>{
  const config = defaultCustomToolConfig();
  const tools = toolsCatalog.map(({id})=>({toolId:id,config:{}}));
  tools.push({toolId:"custom-1",config});
  const resolved = await getToolsForAgent({tools},"owner");
  expect(resolved.map(t=>t.name)).toEqual([...toolsCatalog.map(t=>t.id),"my_custom_tool"]);
  expect(getToolIcon("custom-1",config)).toBe("custom");
  expect(getToolLabel("custom-1",config)).toBe(config.name);
  for(const item of toolsCatalog){
    expect(getToolLabel(item.id)).toBe(item.label);
    expect(getToolIcon(item.id)).toBe(item.icon);
  }
});

test("unknown tool requests, oversized text and incomplete replies fail closed", async () => {
  for (const message of ["calculate", "oversized", "truncated"]) {
    await expect(run(defaultBuilderDefinition(), message)).rejects.toThrow();
  }
});

test("memory keeps only recent complete messages within the character budget", async () => {
  const def = defaultBuilderDefinition();
  def.memory.enabled = true;
  const earlier = [{role:"user",content:"x".repeat(60000)}, ...history];
  await runAgentStream(def, earlier, "now", "owner", () => {}, new AbortController().signal);
  expect(seen.slice(1)).toEqual(["old question", "old reply", "now"]);
});

test("one permitted custom write cannot repeat within a run", async () => {
  const request = spyOn(network, "publicRequest").mockResolvedValue("done");
  try {
    const config = { ...defaultCustomToolConfig(), method: "POST" };
    const def = defaultBuilderDefinition({ tools: [{ toolId: "custom-1", config }] });
    await expect(run(def, "repeat write")).rejects.toThrow("Write already attempted");
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
  }
});
