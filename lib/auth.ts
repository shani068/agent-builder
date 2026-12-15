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
      scope: ["user:email", "repo"],
    },
  },
  plugins: [nextCookies()],
});
