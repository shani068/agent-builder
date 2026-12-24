"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

const SIGN_IN_ROUTE = "/sign-in";
const HOME_ROUTE = "/agents";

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

export async function signOut() {
  await auth.api.signOut({
    headers: await headers(),
  });

  redirect(SIGN_IN_ROUTE);
}

export async function requireAuth() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect(SIGN_IN_ROUTE);
  }

  return session;
}

export async function requireUnAuth() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect(HOME_ROUTE);
  }
}
