"use client";

import { useEffect, useRef, useState } from "react";
import { useCanvasStore } from "@/modules/builder/store/canvas-store";
import { getToolLabel } from "@/modules/builder/lib/tools-catalog";
import { streamAgentRun } from "@/modules/playground/lib/stream-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Input } from "@/components/ui/input";
import { Message, MessageContent, MessageGroup } from "@/components/ui/message";
import { Spinner } from "@/components/ui/spinner";

type ToolStatus = { tool: string; status: "running" | "done" };

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  tools?: ToolStatus[];
  isError?: boolean;
};

export function ChatPanel({
  agentId,
  welcomeMessage,
  starterPrompts,
}: {
  agentId: string;
  welcomeMessage?: string;
  starterPrompts?: string[];
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string>();
  const [isRunning, setIsRunning] = useState(false);
  const activeRun = useRef<AbortController | null>(null);
  useEffect(() => () => activeRun.current?.abort(), []);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [messages]);

  function updateLastMessage(patch: Partial<ChatMessage>) {
    setMessages((prev) => {
      const copy = [...prev];
      copy[copy.length - 1] = { ...copy[copy.length - 1], ...patch };
      return copy;
    });
  }

  async function sendMessage(text: string) {
    if (!text.trim() || activeRun.current) return;
    const definition = useCanvasStore.getState().getDefinition();
    const agent = definition.nodes.find((node) => node.type === "agent");
    const writes = agent?.config.tools.filter(
      ({ config }) => config.type === "custom" && config.method !== "GET"
    ) ?? [];
    if (writes.length) {
      const actions = writes.map(({ config }) =>
        String(config.method) + " " + (URL.parse(String(config.url))?.origin ?? "invalid URL")
      );
      if (!window.confirm(
        "Allow these tools to make real changes during this reply? Each can run once. " +
        "The model chooses the parameters.\n\n" + actions.join("\n")
      )) return;
    }
    const approvedWrites = writes.map(({ toolId }) => toolId);
    const controller = new AbortController();
    activeRun.current = controller;

    setInput("");
    setIsRunning(true);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "", tools: [] },
    ]);

    let assistantText = "";
    const tools: ToolStatus[] = [];

    await streamAgentRun(agentId, { message: text, conversationId, definition, approvedWrites }, (event) => {
      if (event.type === "text_delta") {
        assistantText += event.text;
        updateLastMessage({ content: assistantText });
      }

      if (event.type === "tool_started") {
        tools.push({ tool: event.tool, status: "running" });
        updateLastMessage({ tools: [...tools] });
      }

      if (event.type === "tool_completed") {
        const running = tools.find((t) => t.tool === event.tool && t.status === "running");
        if (running) running.status = "done";
        updateLastMessage({ tools: [...tools] });
      }

      if (event.type === "run_completed") {
        setConversationId(event.conversationId);
        if (!assistantText) updateLastMessage({ content: "No response" });
      }

      if (event.type === "run_failed") {
        if (event.conversationId) setConversationId(event.conversationId);
        updateLastMessage({ content: event.error, isError: true, tools: [] });
      }
    }, controller.signal);

    activeRun.current = null;
    setIsRunning(false);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              {welcomeMessage || "Send a message to test your agent."}
            </p>
            <div className="flex flex-wrap gap-2">
              {(starterPrompts ?? []).map((prompt) => (
                <Button key={prompt} variant="outline" size="sm" onClick={() => sendMessage(prompt)}>
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        )}

        <MessageGroup>
          {messages.map((msg, i) => {
            const isLast = i === messages.length - 1;
            const variant = msg.role === "user" ? "default" : msg.isError ? "destructive" : "muted";

            return (
              <Message key={i} align={msg.role === "user" ? "end" : "start"}>
                <MessageContent>
                  {msg.tools && msg.tools.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1">
                      {msg.tools.map((t, j) => (
                        <Badge key={j} variant="outline">
                          {getToolLabel(t.tool)} {t.status === "running" ? "…" : "✓"}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <Bubble variant={variant}>
                    <BubbleContent className="whitespace-pre-wrap">
                      {msg.content || (isRunning && isLast ? <Spinner /> : "")}
                    </BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
            );
          })}
        </MessageGroup>

        <div ref={bottomRef} />
      </div>

      <form
        className="flex gap-2 border-t border-border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
      >
        <Input
          maxLength={20000}
          aria-label="Message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your agent..."
          disabled={isRunning}
        />
        <Button type="submit" disabled={isRunning || !input.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
}
