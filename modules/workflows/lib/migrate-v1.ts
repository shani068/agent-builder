import type { AgentDefinition } from "@/lib/definition";
import type { BuilderDefinition } from "./schema";
import { builderDefinitionSchema, defaultBuilderDefinition, legacyDefinitionSchema } from "./schema";

function migrateV1ToV2(v1: AgentDefinition): BuilderDefinition {
  const base = defaultBuilderDefinition({
    instructions: v1.instructions,
    modelId: v1.model.modelId,
    tools: v1.tools,
    github: v1.github ?? { owner: "", repo: "", defaultPrNumber: "" },
  });

  return {
    ...base,
    memory: v1.memory,
    limits: {
      maxGraphSteps: 10,
      maxToolCalls: v1.limits.maxToolCalls,
      timeoutMs: v1.limits.timeoutMs,
    },
  };
}

export function loadBuilderDefinition(raw: unknown): BuilderDefinition {
  const legacy = legacyDefinitionSchema.safeParse(raw);
  if (legacy.success) return migrateV1ToV2(legacy.data);
  return builderDefinitionSchema.parse(raw);
}
