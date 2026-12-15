"use client";

import Link from "next/link";
import { AgentBuilder } from "@/modules/builder/components/agent-builder";
import { useAgent } from "@/hooks/use-agents";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function BuilderPageContent({ agentId }: { agentId: string }) {
  const { data: agent, isLoading, isError, refetch } = useAgent(agentId);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
        <p role="alert" className="text-muted-foreground">
          {isError ? "Couldn’t load the agent." : "Agent not found."}
        </p>
        {isError && <Button onClick={() => refetch()}>Try again</Button>}
        <Button render={<Link href="/agents" />} nativeButton={false}>
          Back to agents
        </Button>
      </div>
    );
  }

  return <AgentBuilder key={agent.id} agent={agent} />;
}
