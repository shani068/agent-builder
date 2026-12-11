import { Suspense } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ModeToggle } from "@/components/ui/modal-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuth } from "@/modules/auth/actions";
import { SignOutButton } from "@/app/(auth)/sign-in/_components/sign-out-button";

/** Reads the session, so it must stay inside <Suspense>. */
async function UserBar() {
  const { user } = await requireAuth();

  return (
    <div className="flex items-center gap-3">
      <Avatar>
        {user.image ? <AvatarImage src={user.image} alt="" /> : null}
        <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="grid text-sm leading-tight">
        <span className="font-medium">{user.name}</span>
        <span className="text-muted-foreground">{user.email}</span>
      </div>
      <SignOutButton />
    </div>
  );
}

export default function Home() {
  return (
    <header className="flex items-center justify-between gap-4 border-b px-6 py-3">
      <Suspense fallback={<Skeleton className="h-9 w-64 rounded-full" />}>
        <UserBar />
      </Suspense>
      <ModeToggle />
    </header>
  );
}
