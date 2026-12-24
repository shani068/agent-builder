import { afterEach, expect, test } from "bun:test";
import { streamAgentRun } from "@/modules/playground/lib/stream-client";
import { calculatorTool } from "@/modules/tool/lib/calculator";
import { weatherTool } from "@/modules/tool/lib/weather";
import { createGithubTools } from "@/modules/tool/lib/github";
import { parsePrInput } from "@/modules/tool/lib/github/client";
import { publicRequest } from "@/modules/tool/lib/public-http";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("arithmetic precedence, signs, exponents, decimals and invalid expressions", async () => {
  for (const [expression, expected] of [["12*8","96"],["-2*(3+.5)","-7"],["2**3+6/2","11"],
    ["1/0","Invalid math expression"],["1 2","Invalid math expression"],["(","Invalid math expression"],
    ["abc","Invalid math expression"]]) {
    expect(await calculatorTool.invoke({expression})).toBe(expected);
  }
});

test("public request helper rejects local addresses and unsupported protocols", async () => {
  for (const address of ["http://127.0.0.1","https://[::1]","file:///example"]) {
    await expect(publicRequest(new URL(address),"GET",{},undefined,AbortSignal.timeout(500)))
      .rejects.toThrow(/public endpoint|HTTP or HTTPS/);
  }
});

test("weather geocoding and forecast, no match and upstream failure", async () => {
  globalThis.fetch = async url => url.includes("geocoding")
    ? Response.json({results:[{name:"Paris",country_code:"FR",latitude:1,longitude:2}]})
    : Response.json({current:{temperature_2m:17}});
  const read = () => weatherTool.invoke({location:"Paris"});
  expect(JSON.parse(await read()).location).toBe("Paris, FR");
  globalThis.fetch = async () => Response.json({});
  expect(await read()).toContain("Could not find");
  globalThis.fetch = async () => new Response(null,{status:503});
  expect(await read()).toContain("unavailable");
});

test("all four GitHub tools, missing token, PR URL parsing and provider errors", async () => {
  const tools = createGithubTools("fixture",{owner:"demo",repo:"repo",defaultPrNumber:"12"});
  expect(parsePrInput("https://github.com/test/project/pull/55/files")).toEqual({owner:"test",repo:"project",pullNumber:"55"});
  expect(parsePrInput("invalid").pullNumber).toBe("");
  expect(await createGithubTools(null).github_get_pr.invoke({})).toContain("not connected");
  globalThis.fetch = async (url,opts) => {
    expect(opts.headers.Authorization).toBe("Bearer fixture");
    if (url.includes("/contents/")) {
      expect(url.endsWith("a%20b.txt")).toBe(true);
      return Response.json({content:Buffer.from("read").toString("base64")});
    }
    if (url.includes("/search/code")) return Response.json({items:[{name:"index",repository:{full_name:"demo/repo"}},{name:"other",repository:{full_name:"demo/other"}}]});
    expect(url.endsWith("/repos/demo/repo/pulls/12")).toBe(true);
    return opts.headers.Accept.endsWith("diff") ? new Response("+line") : Response.json({title:"PR"});
  };
  expect(JSON.parse(await tools.github_read_file.invoke({path:"a b.txt"})).content).toBe("read");
  expect(JSON.parse(await tools.github_search_code.invoke({query:"test"}))).toEqual([{name:"index"}]);
  expect(JSON.parse(await tools.github_get_pr.invoke({})).title).toBe("PR");
  expect(await tools.github_get_diff.invoke({})).toBe("+line");
  globalThis.fetch = async () => new Response("private provider details",{status:403});
  expect(await tools.github_get_pr.invoke({})).toBe("GitHub error: GitHub returned HTTP 403");
});

test("SSE parses split UTF-8, CRLF and terminal event with no final newline", async () => {
  const bytes = new TextEncoder().encode('data: {"type":"text_delta","text":"🌍"}\r\n\r\ndata: {"type":"run_completed","conversationId":"abc"}');
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(controller) {
      for(const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    }
  }));
  const events = [];
  await streamAgentRun("id",{},event=>events.push(event));
  expect(events).toEqual([{type:"text_delta",text:"🌍"},{type:"run_completed",conversationId:"abc"}]);
});

test("truncated streams, malformed replies and HTTP failures produce one failure", async () => {
  for(const response of [new Response(""),new Response("data: invalid\n"),new Response("no",{status:401}),new Response("private",{status:500})]) {
    globalThis.fetch = async () => response;
    const events = [];
    await streamAgentRun("id",{},event=>events.push(event));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("run_failed");
    expect(events[0].error).not.toContain("private");
  }
});

test("a configured GitHub pair restricts all four tools to the chosen repository", async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; return Response.json({}); };
  const tools = createGithubTools("fixture", {owner:"demo", repo:"project"});
  await tools.github_read_file.invoke({repo:"another", path:"README.md"});
  await tools.github_search_code.invoke({query:"test", owner:"another"});
  await tools.github_search_code.invoke({query:"term repo:other/project"});
  await tools.github_get_pr.invoke({pr:"https://github.com/demo/another/pull/1"});
  await tools.github_get_diff.invoke({pr:"1", repo:"another"});
  expect(requests).toBe(0);
  await tools.github_get_pr.invoke({pr:"1", owner:"DEMO"});
  expect(requests).toBe(1);
});
