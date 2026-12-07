import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "@prisma/orm-better-auth";
import { db } from "@/src/prisma/db";

export const auth = betterAuth({
  database: prismaAdapter(db),
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID as string,
      clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
    },
  },
  // Lets Better Auth set/clear cookies when its API is called from Server Actions.
  // Must stay the last plugin in the list.
  plugins: [nextCookies()],
});
