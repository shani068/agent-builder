import { Suspense } from "react";
import type { Metadata } from "next";

import { requireUnAuth } from "@/modules/auth/actions";
import { SignInCard } from "./_components/sign-in-card";

export const metadata: Metadata = {
  title: "Sign in · Agent Builder",
};

/** Sends signed-in users home. Reads the session, so it must stay inside <Suspense>. */
async function RedirectIfSignedIn() {
  await requireUnAuth();
  return null;
}

export default function SignInPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <SignInCard />
    </>
  );
}
