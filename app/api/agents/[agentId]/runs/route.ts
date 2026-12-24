import { validateGraph } from "@/modules/runtime/lib/validate-graph";
import { z } from "zod";
import { db } from "@/src/prisma/db";
import { auth } from "@/lib/auth";
import { runAgentStream } from "@/modules/runtime/lib/run-agent";
import { builderDefinitionSchema } from "@/modules/workflows/lib/schema";
import { loadBuilderDefinition } from "@/modules/workflows/lib/migrate-v1";
import { reserveRun, runPolicyError } from "@/modules/runtime/lib/run-policy";

const runRequestSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty").max(20000),
  conversationId: z.string().min(1).max(64).optional(),
  definition: builderDefinitionSchema.optional(),
  approvedWrites: z.array(z.string().max(128)).max(64).default([]),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ agentId: string }> },
) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== new URL(process.env.BETTER_AUTH_URL || req.url).origin)) {
    return new Response("Untrusted origin", { status: 403 });
  }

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

  const denied = runPolicyError(definition, parsed.data.definition ? parsed.data.approvedWrites : []);
  if (denied) return new Response(denied, { status: 403 });

  const existingConversation = conversationId
    ? await db.orm.public.Conversation.select("id")
        .where({ id: conversationId, userId: session.user.id, agentId })
        .first()
    : null;
  if (conversationId && !existingConversation) {
    return new Response("Conversation not found", { status: 404 });
  }

  const release = reserveRun(session.user.id, conversationId);
  if (!release) {
    return new Response("Run limit reached. Wait before retrying.", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }

  const userId = session.user.id;
  const ready = db.transaction(async (tx) => {
    const conversation = existingConversation ??
      await tx.orm.public.Conversation.select("id").create({
        userId,
        agentId,
        title: Array.from(message).slice(0, 60).join(""),
      });
    const history = existingConversation && definition.memory.enabled
      ? (await tx.orm.public.Message.select("role", "content")
          .where({ conversationId: conversation.id })
          .orderBy((m) => m.createdAt.desc())
          .limit(40)
          .all()).reverse()
      : [];
    await tx.orm.public.Message.create({
      conversationId: conversation.id,
      role: "user",
      content: message,
    });
    return { id: conversation.id, history };
  });
  const prepared = await ready.catch(() => null);
  if (!prepared) {
    release();
    return new Response("Unable to start this conversation.", { status: 503 });
  }
  const { id: conversationIdToUse, history } = prepared;
  const toolEvents: { tool: string; status: string }[] = [];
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
            if (event.type === "text_delta") {
              send(event);
              return;
            }
            toolEvents.push({
              tool: event.tool,
              status: event.type === "tool_started" ? "started" : "completed",
            });
            send({ type: event.type, tool: event.tool });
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
        const error = err instanceof Error && err.name === "TimeoutError"
          ? "The agent timed out."
          : "The agent could not finish. Check the model, tools and server configuration.";
        send({
          type: "run_failed",
          error,
          conversationId: conversationIdToUse,
        });
      } finally {
        release();
        if (!cancelled.signal.aborted) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "X-Accel-Buffering": "no",
    },
  });
}
