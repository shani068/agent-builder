import { expect, test } from "bun:test";
import { reserveRun, runPolicyError } from "@/modules/runtime/lib/run-policy";
import {
  builderDefinitionSchema,
  defaultBuilderDefinition,
} from "@/modules/workflows/lib/schema";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";
import { validateGraph } from "@/modules/runtime/lib/validate-graph";

test("run limits isolate users, serialize one conversation and expire", () => {
  const a = reserveRun("first", "thread", 100);
  expect(reserveRun("first", "thread", 101)).toBeNull();
  const b = reserveRun("first", "second", 102);
  expect(reserveRun("first", undefined, 103)).toBeNull();
  const independent = reserveRun("second", "thread", 104);
  expect(independent()).toBe(true);
  a();
  b();
  for (let i = 0; i < 8; i++) reserveRun("first", "thread", 105 + i)();
  expect(reserveRun("first", undefined, 113)).toBeNull();
  expect(reserveRun("first", "thread", 60113)()).toBe(true);
});

test("custom writes require HTTPS, server approval and per-run consent", () => {
  const names = ["AGENT_WRITE_ORIGINS", "AGENT_ALLOWED_MODELS"];
  const saved = names.map((name) => process.env[name]);
  try {
    process.env.AGENT_ALLOWED_MODELS = "gpt-4o-mini";
    process.env.AGENT_WRITE_ORIGINS = "";
    const config = { ...defaultCustomToolConfig(), method: "POST" };
    const def = defaultBuilderDefinition({
      tools: [{ toolId: "custom-1", config }],
    });
    expect(runPolicyError(def, ["custom-1"])).toContain("HTTPS");
    process.env.AGENT_WRITE_ORIGINS = "https://api.example.com";
    expect(runPolicyError(def, [])).toContain("Confirm");
    expect(runPolicyError(def, ["custom-1"])).toBeUndefined();
    config.url = "http://api.example.com";
    expect(runPolicyError(def, ["custom-1"])).toContain("HTTPS");
    config.method = "GET";
    expect(runPolicyError(def, [])).toBeUndefined();
    def.nodes[1].config.modelId = "other";
    expect(runPolicyError(def, [])).toContain("model");
  } finally {
    names.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name];
      else process.env[name] = saved[i];
    });
  }
});

test("tool identities must be unique and match the configuration kind", () => {
  const config = defaultCustomToolConfig();
  for (const tools of [
    [{ toolId: "calculator", config }],
    [
      { toolId: "custom-1", config },
      { toolId: "custom-1", config: { ...config, name: "Two" } },
    ],
  ]) {
    expect(
      builderDefinitionSchema.safeParse(defaultBuilderDefinition({ tools }))
        .success,
    ).toBe(false);
  }
});

test("the step budget covers the end node", () => {
  const draft = defaultBuilderDefinition();
  draft.limits.maxGraphSteps = 2;
  expect(() => validateGraph(draft)).toThrow("step budget");
  draft.limits.maxGraphSteps = 3;
  validateGraph(draft);
});
