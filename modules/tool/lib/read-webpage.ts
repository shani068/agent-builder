import { tool } from "@langchain/core/tools";
import { tavily } from "@tavily/core";
import { z } from "zod";

export const readWebpageTool = tool(
  async ({ url }, options) => {
    const apiKey = process.env.TAVILY_API_KEY;

    if (!apiKey) {
      return "Web page reading is not configured. Add TAVILY_API_KEY to .env";
    }

    const client = tavily({ apiKey });
    let data = await client.extract([url], { format: "text", timeout: 15 });

    if (data.results.length === 0) {
      options?.signal?.throwIfAborted();
      data = await client.extract([url], {
        format: "text",
        timeout: 15,
        extractDepth: "advanced",
      });
    }

    const page = data.results[0];
    if (!page?.rawContent) {
      return "Failed to read page.";
    }

    return JSON.stringify({
      url: page.url,
      title: page.title,
      text: page.rawContent.slice(0, 8000),
    });
  },
  {
    name: "read_webpage",
    description: "Read and extract text from a webpage URL",
    schema: z.object({
      url: z.httpUrl().max(4096).refine((value) => {
        const parsed = URL.parse(value);
        return !!parsed && !parsed.username && !parsed.password;
      }, { abort: true }).describe("Full webpage URL"),
    }),
  }
);