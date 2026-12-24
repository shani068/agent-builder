import { expect, spyOn, test } from "bun:test";
import * as network from "@/modules/tool/lib/public-http";
import { buildCustomTool } from "@/modules/tool/lib/custom-http";
import { defaultCustomToolConfig } from "@/modules/builder/lib/custom-tool";

test("custom tools encode query values and keep JSON strings and typed parameters intact", async () => {
  const request = spyOn(network, "publicRequest").mockResolvedValue("ok");
  try {
    const config = defaultCustomToolConfig();
    config.url = "https://example.com/search?q={{query}}";
    config.parameters.push({ name: "count", required: true, type: "number", description: "" });
    config.parameters.push({ name: "flag", required: false, type: "boolean", description: "" });
    config.headers.push({ key: "X-Count", value: "{{count}}" });
    config.body = '{"text":"{{query}}", "size":{{count}}, "flag":{{flag}}}';
    const args = { query: 'a&b="hello"', count: 2, flag: false };
    for (const method of ["GET", "POST", "PUT", "DELETE"]) {
      expect(await buildCustomTool({...config, method}).invoke(args)).toBe("ok");
      const [url, verb, headers, body] = request.mock.calls.at(-1);
      expect(url.searchParams.get("q")).toBe(args.query);
      expect(verb).toBe(method);
      expect(headers["X-Count"]).toBe("2");
      if (method === "GET") expect(body).toBeUndefined();
      else expect(JSON.parse(body)).toEqual({ text: args.query, size: 2, flag: false });
    }
    const invalid = buildCustomTool({...config, method:"POST", body:"{"});
    await expect(invalid.invoke(args)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(4);
  } finally {
    request.mockRestore();
  }
});

test("custom JSON keeps unquoted string values scalar and bounds expansion", async () => {
  const request = spyOn(network, "publicRequest").mockResolvedValue("ok");
  try {
    const config = { ...defaultCustomToolConfig(), method: "POST", body: '{"text":{{query}}}' };
    const query = "123";
    await buildCustomTool(config).invoke({ query });
    expect(JSON.parse(request.mock.calls[0][3])).toEqual({text:query});
    config.body = JSON.stringify({text:"{{query}}".repeat(40)});
    await expect(buildCustomTool(config).invoke({query:"x".repeat(4000)})).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
  }
});
