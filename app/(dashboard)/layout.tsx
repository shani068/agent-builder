import Link from "next/link";
import { Suspense } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { Logo } from "@/app/(auth)/_components/logo";
import { UserButton } from "@/app/(auth)/_components/user-button";
import { ModeToggle } from "@/components/ui/modal-toggle";
import { Spinner } from "@/components/ui/spinner";
import { requireAuth } from "@/modules/auth/actions";

type DashboardProps = { children: React.ReactNode };

async function Dashboard({ children }: DashboardProps) {
  const { user } = await requireAuth();

  return (
    <div className="flex min-h-full flex-1 flex-col bg-background md:flex-row">
      <aside className="flex shrink-0 flex-wrap items-center justify-between border-b border-border md:w-56 md:flex-col md:flex-nowrap md:items-stretch md:border-r md:border-b-0">
        <div className="flex items-center px-4 py-4 md:border-b">
          <Logo href="/agents" />
        </div>
        <nav className="order-last flex w-full gap-1 px-3 pb-3 md:order-0 md:flex-col md:pt-3">
          <Link
            href="/agents"
            className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            My Agents
          </Link>
          <Link
            href="/agents/new"
            className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            New Agent
          </Link>
        </nav>
        <div className="flex items-center gap-2 px-3 md:mt-auto md:border-t md:py-3">
          <UserButton user={user} />
          <ModeToggle />
        </div>
      </aside>
      <QueryProvider key={user.id}>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </QueryProvider>
    </div>
  );
}

export default function DashboardLayout({ children }: DashboardProps) {
  return (
    <Suspense fallback={<Spinner className="m-auto" />}>
      <Dashboard>{children}</Dashboard>
    </Suspense>
  );
}
