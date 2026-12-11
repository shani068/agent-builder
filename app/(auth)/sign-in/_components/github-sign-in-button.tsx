"use client";

import { useFormStatus } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { GithubIcon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Submit button for the sign-in form. Must be rendered inside a <form>
 * whose action is the `signIn` server action.
 */
export function GithubSignInButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="lg" disabled={pending} className="h-11 w-full text-[15px]">
      {pending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <HugeiconsIcon icon={GithubIcon} strokeWidth={2} data-icon="inline-start" className="size-5" />
      )}
      {pending ? "Redirecting to GitHub…" : "Continue with GitHub"}
    </Button>
  );
}
