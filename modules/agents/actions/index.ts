"use server";

import { defaultDefinition, type AgentDefinition } from "@/lib/definition";
import { getTemplate } from "@/lib/templates";
import { requireAuth } from "@/modules/auth/actions";
import { db } from "@/src/prisma/db";

const MAX_ID_LENGTH = 64;

function assertId(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_ID_LENGTH) {
    throw new Error(`Invalid ${label}.`);
  }
}

/**
 * Copies a definition into plain JSON for a jsonb column. `tools[].config` is typed
 * `unknown`, so this also drops anything JSON can't hold (undefined, functions).
 */
function toJson(definition: AgentDefinition) {
  return JSON.parse(JSON.stringify(definition));
}

/**
 * Lists the signed-in user's agents, most recently updated first.
 */
export async function listAgents() {
  const { user } = await requireAuth();

  return db.orm.public.Agent.select("id", "name", "description", "icon", "templateId", "createdAt", "updatedAt")
    .where({ userId: user.id })
    .orderBy((agent) => agent.updatedAt.desc())
    .all();
}

/**
 * Returns one of the signed-in user's agents, or null if it doesn't exist or belongs to someone else.
 */
export async function fetchAgent(agentId: string) {
  assertId(agentId, "agent id");
  const { user } = await requireAuth();

  return db.orm.public.Agent.where({ id: agentId, userId: user.id }).first();
}

/**
 * Creates an empty agent with the default definition. Returns the new agent's id.
 */
export async function createBlankAgent() {
  const { user } = await requireAuth();

  const agent = await db.orm.public.Agent.select("id").create({
    userId: user.id,
    name: "Untitled agent",
    draftDefinition: toJson(defaultDefinition()),
  });

  return { id: agent.id };
}

/** Fields of an agent the owner can change. Everything is optional; send only what changed. */
export type AgentUpdate = {
  name?: string;
  description?: string;
  icon?: string;
  welcomeMessage?: string;
  starterPrompts?: string[];
  draftDefinition?: AgentDefinition;
  canvas?: Record<string, unknown>;
};

const LIMITS = {
  name: 100,
  description: 500,
  icon: 16,
  welcomeMessage: 1000,
  starterPrompts: 6,
  starterPrompt: 200,
  instructions: 20000,
  maxToolCalls: 50,
  timeoutMs: 600000,
  canvasBytes: 500000,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(value: unknown, field: string, max: number, { required = false } = {}) {
  if (typeof value !== "string") {
    throw new Error(`${field} must be text.`);
  }
  const text = value.trim();
  if (required && text.length === 0) {
    throw new Error(`${field} can't be empty.`);
  }
  if (text.length > max) {
    throw new Error(`${field} must be ${max} characters or fewer.`);
  }
  return text;
}

function readStarterPrompts(value: unknown) {
  if (!Array.isArray(value) || value.length > LIMITS.starterPrompts) {
    throw new Error(`Starter prompts must be a list of up to ${LIMITS.starterPrompts} items.`);
  }
  return value
    .map((prompt) => readText(prompt, "Starter prompt", LIMITS.starterPrompt))
    .filter((prompt) => prompt.length > 0);
}

function isIntegerInRange(value: unknown, min: number, max: number) {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** Checks a definition sent by the client matches `AgentDefinition`. */
function readDefinition(value: unknown): AgentDefinition {
  const invalid = (reason: string) => new Error(`Invalid agent definition: ${reason}.`);

  if (!isPlainObject(value)) throw invalid("not an object");
  const { schemaVersion, instructions, model, tools, memory, limits, github } = value;

  if (schemaVersion !== 1) throw invalid("unsupported schemaVersion");
  readText(instructions, "Instructions", LIMITS.instructions);
  if (!isPlainObject(model) || model.provider !== "openai" || typeof model.modelId !== "string" || !model.modelId) {
    throw invalid("model needs provider \"openai\" and a modelId");
  }
  if (
    !Array.isArray(tools) ||
    !tools.every((tool) => isPlainObject(tool) && typeof tool.toolId === "string" && isPlainObject(tool.config))
  ) {
    throw invalid("each tool needs a toolId and a config object");
  }
  if (!isPlainObject(memory) || typeof memory.enabled !== "boolean") {
    throw invalid("memory.enabled must be true or false");
  }
  if (
    !isPlainObject(limits) ||
    !isIntegerInRange(limits.maxToolCalls, 0, LIMITS.maxToolCalls) ||
    !isIntegerInRange(limits.timeoutMs, 1000, LIMITS.timeoutMs)
  ) {
    throw invalid(`limits must be 0-${LIMITS.maxToolCalls} tool calls and 1000-${LIMITS.timeoutMs} ms`);
  }
  if (
    github !== undefined &&
    !(
      isPlainObject(github) &&
      typeof github.owner === "string" &&
      typeof github.repo === "string" &&
      typeof github.defaultPrNumber === "string"
    )
  ) {
    throw invalid("github needs owner, repo and defaultPrNumber as text");
  }

  return value as AgentDefinition;
}

function readCanvas(value: unknown) {
  if (!isPlainObject(value)) {
    throw new Error("Canvas must be an object.");
  }
  const json = JSON.stringify(value);
  if (json.length > LIMITS.canvasBytes) {
    throw new Error("Canvas is too large.");
  }
  return JSON.parse(json);
}

/**
 * Updates one of the signed-in user's agents with the fields given.
 * Returns the updated agent, or null if it doesn't exist or belongs to someone else.
 */
export async function updateAgent(agentId: string, changes: AgentUpdate) {
  assertId(agentId, "agent id");
  const { user } = await requireAuth();

  if (!isPlainObject(changes)) {
    throw new Error("Invalid changes.");
  }

  // Copy only the fields an owner may edit, so ids and ownership can't be changed.
  const data: {
    name?: string;
    description?: string;
    icon?: string;
    welcomeMessage?: string;
    starterPrompts?: string[];
    draftDefinition?: ReturnType<typeof toJson>;
    canvas?: ReturnType<typeof readCanvas>;
  } = {};

  if (changes.name !== undefined) data.name = readText(changes.name, "Name", LIMITS.name, { required: true });
  if (changes.description !== undefined) {
    data.description = readText(changes.description, "Description", LIMITS.description);
  }
  if (changes.icon !== undefined) data.icon = readText(changes.icon, "Icon", LIMITS.icon, { required: true });
  if (changes.welcomeMessage !== undefined) {
    data.welcomeMessage = readText(changes.welcomeMessage, "Welcome message", LIMITS.welcomeMessage);
  }
  if (changes.starterPrompts !== undefined) data.starterPrompts = readStarterPrompts(changes.starterPrompts);
  if (changes.draftDefinition !== undefined) data.draftDefinition = toJson(readDefinition(changes.draftDefinition));
  if (changes.canvas !== undefined) data.canvas = readCanvas(changes.canvas);

  if (Object.keys(data).length === 0) {
    throw new Error("Nothing to update.");
  }

  return db.orm.public.Agent.where({ id: agentId, userId: user.id }).update(data);
}

/**
 * Deletes one of the signed-in user's agents.
 * Returns the deleted agent's id, or null if it doesn't exist or belongs to someone else.
 */
export async function deleteAgent(agentId: string) {
  assertId(agentId, "agent id");
  const { user } = await requireAuth();

  const deleted = await db.orm.public.Agent.select("id").where({ id: agentId, userId: user.id }).delete();

  return deleted ? { id: deleted.id } : null;
}

/**
 * Creates an agent from one of the built-in templates. Returns the new agent's id.
 */
export async function createFromTemplate(templateId: string) {
  assertId(templateId, "template id");
  const template = getTemplate(templateId);
  if (!template) {
    throw new Error("Template not found.");
  }

  const { user } = await requireAuth();

  const agent = await db.orm.public.Agent.select("id").create({
    userId: user.id,
    templateId: template.id,
    name: template.name,
    description: template.description,
    icon: template.icon,
    welcomeMessage: template.welcomeMessage,
    starterPrompts: template.starterPrompts,
    draftDefinition: toJson(template.definition()),
  });

  return { id: agent.id };
}

export async function saveAgent(
  agentId: string,
  data: Required<Pick<AgentUpdate, "name" | "description" | "draftDefinition" | "canvas">>,
) {
  if (!isPlainObject(data) || data.draftDefinition === undefined) {
    throw new Error("Invalid agent data.");
  }

  const agent = await updateAgent(agentId, {
    name: data.name,
    description: data.description,
    draftDefinition: data.draftDefinition,
    canvas: data.canvas,
  });

  if (!agent) {
    throw new Error("Agent not found");
  }

  return agent;
}
