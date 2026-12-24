import type { RunEvent } from "@/modules/runtime/lib/run-agent";

type StreamEvent =
  | Extract<RunEvent, { type: "text_delta" }>
  | { type: "tool_started" | "tool_completed"; tool: string }
  | { type: "run_completed"; conversationId: string }
  | { type: "run_failed"; error: string; conversationId?: string };

export async function streamAgentRun(
  agentId: string,
  body: { message: string; conversationId?: string; definition: unknown; approvedWrites?: string[] },
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
) {
  try {
    const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      const text = res.status < 500 ? await res.text() : "";
      onEvent({ type: "run_failed", error: text || `Request failed (${res.status})` });
      return;
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += value ?? "";
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5)) as StreamEvent;
          onEvent(event);
          if (event.type === "run_completed" || event.type === "run_failed") return;
        }
        if (done) break;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    onEvent({ type: "run_failed", error: "The reply ended unexpectedly. Please try again." });
  } catch {
    if (!signal?.aborted) {
      onEvent({ type: "run_failed", error: "Could not read the reply. Please try again." });
    }
  }
}
