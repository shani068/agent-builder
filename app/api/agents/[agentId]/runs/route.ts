import { validateGraph } from "@/modules/runtime/lib/validate-graph";
import { z } from "zod";
import { db } from "@/src/prisma/db";
import { auth } from "@/lib/auth";
import { runAgentStream } from "@/modules/runtime/lib/run-agent";
import { builderDefinitionSchema } from "@/modules/workflows/lib/schema";
import { loadBuilderDefinition } from "@/modules/workflows/lib/migrate-v1";

// What the chat panel sends us. `definition` is the (maybe unsaved) canvas.
// If it is missing we fall back to the agent's saved draft.
const runRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(20000),
  conversationId: z.string().min(1).max(64).optional(),
  definition: builderDefinitionSchema.optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ agentId: string }> },
) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { agentId } = await params;
  if (!agentId || agentId.length > 64) return new Response("Invalid agent", { status: 400 });
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return new Response("Expected JSON", { status: 415 });
  }

  const maxBytes = 1024 * 1024;
  if (Number(req.headers.get("content-length")) > maxBytes) {
    return new Response("Request too large", { status: 413 });
  }
  const reader = req.body?.getReader();
  if (!reader) return new Response("Missing request body", { status: 400 });
  let bytes = 0;
  const decoder = new TextDecoder();
  let body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return new Response("Request too large", { status: 413 });
    }
    body += decoder.decode(value, { stream: true });
  }
  let input: unknown;
  try {
    input = JSON.parse(body + decoder.decode());
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const parsed = runRequestSchema.safeParse(input);

  if (!parsed.success) {
    return new Response(parsed.error.issues[0]?.message ?? "Invalid request", {
      status: 400,
    });
  }

  const { message, conversationId } = parsed.data;

  const owned = db.orm.public.Agent.where({ id: agentId, userId: session.user.id });
  const agent = parsed.data.definition
    ? await owned.select("id").first()
    : await owned.select("draftDefinition").first();

  if (!agent) {
    return new Response("Not found", { status: 404 });
  }

  let definition;
  try {
    definition = parsed.data.definition ?? loadBuilderDefinition("draftDefinition" in agent ? agent.draftDefinition : null);
    validateGraph(definition);
  } catch (error) {
    const message = error instanceof Error && !(error instanceof z.ZodError) ? error.message : "Invalid saved workflow";
    return new Response(message, { status: 400 });
  }

  const existingConversation = conversationId
    ? await db.orm.public.Conversation.select("id")
        .where({ id: conversationId, userId: session.user.id, agentId })
        .first()
    : null;
  if (conversationId && !existingConversation) {
    return new Response("Conversation not found", { status: 404 });
  }

  const conversation =
    existingConversation ??
    (await db.orm.public.Conversation.select("id").create({
      userId: session.user.id,
      agentId,
      title: message.slice(0, 60),
    }));

  const conversationIdToUse = conversation.id;
  const history = existingConversation && definition.memory.enabled
    ? (await db.orm.public.Message.select("role", "content")
        .where({ conversationId: conversationIdToUse })
        .orderBy((m) => m.createdAt.desc())
        .limit(40)
        .all()).reverse()
    : [];

  await db.orm.public.Message.create({
    conversationId: conversationIdToUse,
    role: "user",
    content: message,
  });

  const toolEvents: {
    tool: string;
    status: string;
    input?: unknown;
    output?: string;
  }[] = [];
  const encoder = new TextEncoder();

  const cancelled = new AbortController();
  const signal = AbortSignal.any([req.signal, cancelled.signal]);
  const stream = new ReadableStream({
    cancel() {
      cancelled.abort();
    },
    async start(controller) {
      function send(data: unknown) {
        if (signal.aborted) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      }

      try {
        const assistantText = await runAgentStream(
          definition,
          history,
          message,
          session.user.id,
          (event) => {
            if (event.type === "tool_started") {
              toolEvents.push({
                tool: event.tool,
                input: event.input,
                status: "started",
              });
            }
            if (event.type === "tool_completed") {
              toolEvents.push({
                tool: event.tool,
                output: event.output,
                status: "completed",
              });
            }
            send(event);
          },
          signal,
        );
        if (signal.aborted) return;

        await db.orm.public.Message.create({
          conversationId: conversationIdToUse,
          role: "assistant",
          content: assistantText || "No response",
          toolEvents: JSON.parse(JSON.stringify(toolEvents)),
        });

        send({ type: "run_completed", conversationId: conversationIdToUse });
      } catch (err) {
        if (signal.aborted) return;
        // Provider errors can contain credentials or request data.
        const error = err instanceof Error && err.name === "TimeoutError"
          ? "The agent timed out."
          : "The agent could not finish. Check the model, tools and server configuration.";
        send({
          type: "run_failed",
          error,
          conversationId: conversationIdToUse,
        });
      }

      if (!signal.aborted) controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      Connection: "keep-alive",
    },
  });
}
