# Authentication & Security

Read for sign-in and sign-out, sessions, protected pages or actions, Better Auth config, or security hardening.

## Project specifics

- Server config is in `lib/auth.ts` (Better Auth + Prisma adapter, GitHub OAuth). `nextCookies()` must stay the **last** plugin.
- Sign-in and sign-out use server actions. The HTTP handler is `app/api/auth/[...all]/route.ts`.
- Server helpers are in `modules/auth/actions`. Use them instead of calling `auth.api` directly:
  - `requireAuth()` gates pages, layouts and actions that need a user, and returns the session.
  - `requireUnAuth()` keeps signed-in users off auth pages.
  - `signIn()` / `signOut()` start the GitHub flow and end the session.
- Authorize on the server in every action and route handler. A check in a layout or in `proxy` does not protect an action.
- With `cacheComponents` on, reading the session is request-time work. Keep it inside `<Suspense>` and out of `"use cache"` scopes.
- Auth secrets (`BETTER_AUTH_SECRET`, and the GitHub credentials that `lib/auth.ts` reads) belong in `.env` only.

## Skills

| Skill | Use when | Skip when |
| --- | --- | --- |
| `better-auth-security-best-practices` | Changing `lib/auth.ts`, adding providers or plugins, rate limiting, secrets, trusted origins, cookie and session settings, OAuth token handling, audit logging, security reviews | Just calling `requireAuth()` from a new page or action |
| `prisma-8` | Changing the Better Auth models in the contract (see [database.md](database.md)) | |

## Next.js docs (`node_modules/next/dist/docs/app/guides/`)

`authentication.md`, `authentication-with-cache-components.md`, `data-security.md`
