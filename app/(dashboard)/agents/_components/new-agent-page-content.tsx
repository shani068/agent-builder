"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useCreateAgentFromTemplate, useCreateBlankAgent } from "@/hooks/use-agents";
import { agentTemplates } from "@/lib/templates";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TemplateCard } from "./template-card";

export function NewAgentPageContent() {
  const router = useRouter();
  const [opening, startTransition] = useTransition();
  const createBlank = useCreateBlankAgent();
  const createTemplate = useCreateAgentFromTemplate();
  const busy = opening || createBlank.isPending || createTemplate.isPending;

  function openBuilder({ id }: { id: string }) {
    startTransition(() => router.push(`/agents/${encodeURIComponent(id)}/builder`));
  }

  function createAgent(templateId?: string) {
    if (busy) return;
    if (templateId) {
      createBlank.reset();
      createTemplate.mutate(templateId, { onSuccess: openBuilder });
    } else {
      createTemplate.reset();
      createBlank.mutate(undefined, { onSuccess: openBuilder });
    }
  }

  return (
    <div className="flex flex-1 flex-col p-6">
      <div className="mb-6">
        <h1 className="font-heading text-2xl font-semibold">Create Agent</h1>
        <p className="text-muted-foreground text-sm">
          Start from a template or build from scratch.
        </p>
      </div>

      {(createBlank.isError || createTemplate.isError) && (
        <p role="alert" className="sticky top-2 z-10 mb-4 rounded-xl bg-background p-3 text-sm text-destructive ring-1 ring-destructive/30">
          Couldn’t confirm creation. Check My Agents before trying again.
        </p>
      )}
      {opening && <p role="status" className="mb-4 text-sm">Opening builder…</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="text-2xl">📄</span>
              Blank Agent
            </CardTitle>
            <CardDescription>Start with empty instructions and add tools later.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">Good if you know exactly what you want.</p>
          </CardContent>
          <CardFooter>
            <Button onClick={() => createAgent()} disabled={busy}>
              {createBlank.isPending ? "Creating..." : "Start blank"}
            </Button>
          </CardFooter>
        </Card>

        {agentTemplates.map((template) => (
          <TemplateCard
            key={template.id}
            template={template}
            disabled={busy}
            creating={createTemplate.isPending && createTemplate.variables === template.id}
            onCreate={() => createAgent(template.id)}
          />
        ))}
      </div>
    </div>
  );
}
