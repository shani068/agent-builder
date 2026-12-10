# Backend & API

Read for server actions, route handlers, server-side data fetching, caching or request interception.

## Conventions

- **Mutations:** use server actions in `modules/<feature>/actions/` (`"use server"`), following `modules/auth/actions/index.ts`. Every action checks the session (see [auth.md](auth.md)) and validates its input before it touches data.
- **Route handlers** (`app/api/**/route.ts`): only for endpoints an external caller needs over HTTP (webhooks, OAuth callbacks, streaming). Don't add them for the app's own UI.
- **Data access:** query through `db` from `@/src/prisma/db`, on the server only (see [database.md](database.md)). Never import it into client components.
- **Caching:** `next.config.ts` enables `cacheComponents` and `partialPrefetching`. Request-time APIs (`headers()`, `cookies()`, sessions, uncached queries) must sit under a `<Suspense>` boundary. Otherwise Next raises a blocking-route error. Cache stable data with `"use cache"`. Read the caching docs below before changing data flow; older `fetch`/`revalidate`/`dynamic` patterns behave differently here.
- **Request interception:** Next 16 renames `middleware` to `proxy`.
- **Env vars:** read on the server with `process.env`. Only `NEXT_PUBLIC_*` vars reach the client. Add new vars to `.env.example`.

## Skills

| Skill | Use when |
| --- | --- |
| `vercel-react-best-practices` | Server data fetching, avoiding request waterfalls, caching, server action and route handler performance (its `server-*` and `async-*` rules) |
| `prisma-8` | The change includes a query or schema work. Go through [database.md](database.md) |

## Next.js docs (`node_modules/next/dist/docs/app/`)

`getting-started/caching.md`, `getting-started/fetching-data.md`, `getting-started/mutating-data.md`, `getting-started/route-handlers.md`, `getting-started/proxy.md`, `guides/server-actions.md`, `guides/streaming.md`, `api-reference/directives/use-cache.md`
