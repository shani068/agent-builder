import { db } from "@/src/prisma/db";

export async function getGithubToken(userId: string) {
  const account = await db.orm.public.Account.select("accessToken")
    .where({ userId, providerId: "github" })
    .first();

  return account?.accessToken ?? null;
}
