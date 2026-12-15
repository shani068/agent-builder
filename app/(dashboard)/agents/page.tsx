"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAgents } from "@/hooks/use-agents";
import { AgentCard } from "./_components/agent-card";

export default function AgentsPage() {
  const { data: agents, isPending, isError, refetch } = useAgents();

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-semibold">My Agents</h1>
        <Button render={<Link href="/agents/new" />} nativeButton={false}>
          Create Agent
        </Button>
      </header>
      {isPending ? (
        <Spinner className="m-auto" />
      ) : isError ? (
        <div role="alert" className="m-auto space-y-3 text-center">
          <p>Couldn’t load agents.</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : agents.length === 0 ? (
        <p className="m-auto text-muted-foreground">No agents yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => <AgentCard key={agent.id} agent={agent} />)}
        </div>
      )}
    </main>
  );
}
