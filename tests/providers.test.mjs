import { afterAll, expect, mock, test } from "bun:test";
const original = process.env.TAVILY_API_KEY;
afterAll(() => {
  if (original === undefined) delete process.env.TAVILY_API_KEY;
  else process.env.TAVILY_API_KEY = original;
});
const depths = [];
mock.module("@tavily/core", () => ({ tavily: () => ({
  search: async () => ({results:[{title:"Page",url:"https://example.com",content:"x".repeat(5000)}]}),
  extract: async ([url],options) => {
    depths.push(options.extractDepth);
    if (!options.extractDepth) return { results: [] };
    return {results:[{url, title:"Page", rawContent:"a".repeat(9000)}]};
  },
}) }));
const {webSearchTool} = await import("@/modules/tool/lib/web-search");
const {readWebpageTool} = await import("@/modules/tool/lib/read-webpage");

test("Tavily disabled tools report missing configuration", async () => {
  delete process.env.TAVILY_API_KEY;
  expect(await webSearchTool.invoke({query:"sample"})).toContain("not configured");
  expect(await readWebpageTool.invoke({url:"https://example.com"})).toContain("not configured");
});

test("Tavily response sizes and advanced extraction retry", async () => {
  process.env.TAVILY_API_KEY = "fixture";
  expect(JSON.parse(await webSearchTool.invoke({query:"sample"}))[0].snippet).toHaveLength(2000);
  expect(JSON.parse(await readWebpageTool.invoke({url:"https://example.com"})).text).toHaveLength(8000);
  expect(depths).toEqual([undefined,"advanced"]);
});
