# Database & Data Modeling

Read for any change to the data contract, migrations or queries.

**This project uses Prisma 8 (RC), not Prisma 7.** There is no `schema.prisma` and no `@prisma/client`. APIs, CLI commands and file layout differ from what you remember. Load the `prisma-8` skill before writing any Prisma code:
`node_modules/@prisma/orm-postgres/skills/prisma-8/SKILL.md`. It routes to version-matched references next to it. `prisma-8.md` in the repo root is the generated setup guide; the skill supersedes it.

## Project specifics

- Contract: `src/prisma/contract.prisma`. After editing it, run `bun run contract:emit` and commit the regenerated `contract.json` and `contract.d.ts`. Never hand-edit generated files.
- Client: `import { db } from "@/src/prisma/db"`. Models are under `db.orm.public.<Model>`. Use it on the server only.
- Migrations live in `migrations/`. Plan and apply them as the skill describes. Never reset or drop a database.
- `User`, `Session`, `Account` and `Verification` belong to Better Auth. Changing them also needs [auth.md](auth.md), because their fields must match what Better Auth expects. App models go below the `App models` marker.

## Other Prisma skills in `node_modules`

`prisma-platform-core-concepts` (`node_modules/prisma/skills/`) and `prisma-composer-core-concepts` (`node_modules/@prisma/composer/skills/`) are for Prisma's hosting and Composer products. Use them only if the task explicitly involves deploying to the Prisma Platform or using Composer.
