import { z } from "zod";

const paramSchema = z.object({
  name: z.string().regex(/^[a-zA-Z_]\w{0,63}$/).refine((name) => !Object.hasOwn(Object.prototype, name)),
  type: z.enum(["string", "number", "boolean"]),
  description: z.string(),
  required: z.boolean(),
});

export const customToolSchema = z.object({
  type: z.literal("custom"),
  name: z.string().trim().min(1).max(64),
  description: z.string().max(4000),
  method: z.enum(["GET", "POST", "PUT", "DELETE"]),
  url: z.string().max(4096).refine((value) => {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password &&
        !url.hostname.includes("{");
    } catch {
      return false;
    }
  }, "Provide a valid HTTP or HTTPS URL with a fixed host"),
  headers: z.array(z.object({
    key: z.string().regex(/^[a-zA-Z0-9_-]*$/).refine((key) =>
      !/^(host|connection|transfer-encoding|content-length|upgrade|expect|trailer|proxy-.*)$/i.test(key)),
    value: z.string().regex(/^[^\r\n]*$/),
  })).max(64),
  body: z.string().max(64000),
  parameters: z.array(paramSchema).max(64).refine((params) =>
    new Set(params.map((p) => p.name)).size === params.length, "Use unique parameter names"),
  timeoutMs: z.number().int().positive().max(600000),
});

export type CustomToolConfig = z.infer<typeof customToolSchema>;
export type CustomToolParam = z.infer<typeof paramSchema>;

export function defaultCustomToolConfig(): CustomToolConfig {
  return {
    type: "custom",
    name: "My Custom Tool",
    description: "Describe what this tool does so the AI knows when to use it.",
    method: "GET",
    url: "https://api.example.com/endpoint",
    headers: [{ key: "Content-Type", value: "application/json" }],
    body: '{\n  "query": "{{query}}"\n}',
    parameters: [
      {
        name: "query",
        type: "string",
        description: "The search query",
        required: true,
      },
    ],
    timeoutMs: 10000,
  };
}

// OpenAI only allows letters, numbers, "_" and "-" in tool names.
// "My Weather Tool!" becomes "my_weather_tool".
export function toToolName(name: string) {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return cleaned || "custom_tool";
}
