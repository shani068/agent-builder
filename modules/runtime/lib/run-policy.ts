import type { BuilderDefinition } from "@/modules/workflows/lib/schema";

type Usage = { starts: number[]; active: Set<string> };
const usage = new Map<string, Usage>();
const minute = 60_000;
let nextCleanup = 0;

export function reserveRun(userId: string, conversationId?: string, now = Date.now()) {
  if (now >= nextCleanup) {
    for (const [id, entry] of usage) {
      if (!entry.active.size && entry.starts[entry.starts.length - 1] <= now - minute) usage.delete(id);
    }
    nextCleanup = now + minute;
  }

  const entry = usage.get(userId) ?? { starts: [], active: new Set<string>() };
  entry.starts = entry.starts.filter((time) => time > now - minute);
  const key = conversationId ?? crypto.randomUUID();
  if (entry.starts.length >= 10 || entry.active.size >= 2 || entry.active.has(key)) return null;
  entry.starts.push(now);
  entry.active.add(key);
  usage.set(userId, entry);
  return () => entry.active.delete(key);
}

function allowedValues(value?: string) {
  return value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];
}

export function runPolicyError(definition: BuilderDefinition, approvedWrites: string[]) {
  const agent = definition.nodes.find((node) => node.type === "agent");
  if (!agent) return "Missing agent.";
  const models = allowedValues(process.env.AGENT_ALLOWED_MODELS);
  if (models.length && !models.includes(agent.config.modelId)) return "This model is unavailable.";
  const origins = allowedValues(process.env.AGENT_WRITE_ORIGINS);
  for (const { toolId, config } of agent.config.tools) {
    if (config.type !== "custom" || config.method === "GET") continue;
    const url = new URL(String(config.url));
    if (url.protocol !== "https:" || !origins.includes(url.origin)) {
      return "Custom writes require an HTTPS origin approved by the server.";
    }
    if (!approvedWrites.includes(toolId)) return "Confirm custom writes before running.";
  }
}
