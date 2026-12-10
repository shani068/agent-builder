# Frontend & UI

Read for work on pages, layouts, components, styling, client hooks or client-side data.

## Conventions

- **Primitives:** reuse `components/ui/*` first. They are shadcn components on **Base UI** (`@base-ui/react`), not Radix, so don't copy Radix-based shadcn examples or `asChild` patterns. Add new ones with `bunx shadcn add <name>`, which uses `components.json` (style `base-luma`).
- **Icons:** `HugeiconsIcon` from `@hugeicons/react` with icons from `@hugeicons/core-free-icons`. `components.json` says `lucide`, but the code uses Hugeicons. Follow the code.
- **Class names:** `cn` from `@/lib/utils`. Theme tokens and dark mode are in `app/globals.css` (Tailwind v4, CSS-first, no `tailwind.config`). Dark mode comes from `next-themes` via the `.dark` class.
- **Server vs client:** pages and layouts are Server Components by default. Add `"use client"` only to the leaf that needs state, effects or browser APIs.
- **Providers:** global client providers (TanStack Query, theme, tooltip) are composed in `components/providers/provider.tsx`. Add new global providers there, not in `app/layout.tsx`.
- **Client data:** use TanStack Query for client-side fetching and caching. Mutations go through server actions in `modules/<feature>/actions` (see [backend.md](backend.md)).

## Skills

| Skill | Use when | Skip when |
| --- | --- | --- |
| `vercel-react-best-practices` | Writing or reviewing React/Next components, data fetching, rendering or bundle work, performance fixes | Pure copy, styling or config changes |
| `frontend-design` | Building a new page or screen, or redesigning existing UI where visual direction matters | Small tweaks to existing UI; wiring logic into existing components |

When you use `frontend-design`, express its direction through the existing primitives and the tokens in `globals.css`. Don't add a parallel design system.

## Next.js docs (`node_modules/next/dist/docs/app/`)

`getting-started/server-and-client-components.md`, `getting-started/layouts-and-pages.md`, `getting-started/css.md`, `guides/preserving-ui-state.md`, `guides/view-transitions.md`
