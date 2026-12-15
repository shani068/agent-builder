"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

const SIGN_IN_ROUTE = "/sign-in";
const HOME_ROUTE = "/agents";

/**
 * Starts the GitHub OAuth flow and sends the user to GitHub's consent screen.
 */
export async function signIn() {
  const { url } = await auth.api.signInSocial({
    body: {
      provider: "github",
      callbackURL: HOME_ROUTE,
    },
  });

  if (!url) {
    throw new Error("Failed to start GitHub sign-in.");
  }

  redirect(url);
}

/**
 * Ends the current session and sends the user to the sign-in page.
 */
export async function signOut() {
  await auth.api.signOut({
    headers: await headers(),
  });

  redirect(SIGN_IN_ROUTE);
}

/**
 * Returns the current session, or redirects to the sign-in page if there is none.
 * Use in pages, layouts and actions that need a signed-in user.
 */
export async function requireAuth() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect(SIGN_IN_ROUTE);
  }

  return session;
}

/**
 * Redirects signed-in users away (e.g. from the sign-in page).
 */
export async function requireUnAuth() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect(HOME_ROUTE);
  }
}
