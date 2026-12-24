import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { publicRequest } from "./public-http";
import { toToolName, type CustomToolConfig } from "@/modules/builder/lib/custom-tool";

function fillTemplate(template: string, params: Record<string, unknown>, encode = false) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = Object.hasOwn(params, key) ? String(params[key] ?? "") : "";
    return encode ? encodeURIComponent(value) : value;
  });
}

export function buildCustomTool(config: CustomToolConfig) {
  const paramSchema: Record<string, z.ZodType> = {};

  for (const param of config.parameters) {
    let field: z.ZodType =
      param.type === "number"
        ? z.number()
        : param.type === "boolean"
          ? z.boolean()
          : z.string().max(4096);

    if (!param.required) {
      field = field.optional();
    }

    paramSchema[param.name] = field.describe(param.description);
  }

  return tool(
    async (params, options) => {
      const values = params as Record<string, unknown>;
      const templates = [config.url, config.body, ...config.headers.map((header) => header.value)];
      let expandedSize = 0;
      for (const template of templates) {
        expandedSize += template.length;
        for (const [, key] of template.matchAll(/\{\{(\w+)\}\}/g)) {
          expandedSize += Object.hasOwn(values, key) ? String(values[key] ?? "").length : 0;
        }
        if (expandedSize > 128000) throw new Error("Custom request too large");
      }
      const url = new URL(fillTemplate(config.url, values, true));
      if (url.origin !== new URL(config.url).origin) throw new Error("Invalid endpoint");
      const headers: Record<string, string> = {};

      for (const h of config.headers) {
        if (h.key) headers[h.key] = fillTemplate(h.value, values);
      }

      const timeout = AbortSignal.timeout(config.timeoutMs);
      const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      let body: string | undefined;
      if (config.method !== "GET" && config.body) {
        body = config.body.replace(/"(?:\\.|[^"\\])*"|\{\{(\w+)\}\}/g, (part, key) => {
          if (key) return JSON.stringify(Object.hasOwn(values, key) ? values[key] ?? null : null);
          return part.replace(/\{\{(\w+)\}\}/g, (_, name) => {
            const value = Object.hasOwn(values, name) ? values[name] : "";
            return JSON.stringify(String(value ?? "")).slice(1, -1);
          });
        });
        JSON.parse(body);
      }
      return publicRequest(url, config.method, headers, body, signal);
    },
    {
      name: toToolName(config.name),
      description: config.description,
      schema: z.object(paramSchema),
    }
  );
}