# Agent Builder review

Reviewed on 16 December 2026 on `feat/github-sign-in`. Changes are in the working tree. The review includes the earlier uncommitted save and login fixes.

## Result

The production app built and ran locally. The main agent workflow passed in headless Chrome against an isolated PostgreSQL database. The browser used real Better Auth test sessions, the actual Prisma client, the Next.js server actions and route handlers, and a local OpenAI-compatible streaming fixture. No customer records or production services were changed.

An import and declaration scan covered 133 application TypeScript and TSX files after cleanup, including 785 function-like declarations with bodies. A separate Bun smoke check imported all 64 UI modules and enumerated 387 exports. These counts describe the inventory. They do not establish individual behavioral coverage. The review focused on reachable application code. Generated Prisma declarations, dependency internals, and unused UI variants did not receive exhaustive manual review.

## Findings and fixes

| Area | Finding and change | Verification |
| --- | --- | --- |
| Build and configuration | Fixed the incorrect plural `modules/tools` path that broke compilation and caused an implicit-any error. Prefer `OPENAI_API_KEY` and support the existing `OPEN_AI_API_KEY` spelling. Added OpenAI and Tavily placeholders to the sanitized environment template. | Strict TypeScript, production build, simulated chat |
| Authentication | GitHub sign-in and authenticated visits to the sign-in page return to `/agents`. Sign-out still goes to `/sign-in`. Removed redundant email scope from the provider's additional scopes. Updated the consent text to disclose repository permissions. | Intercepted the OAuth redirect and checked state and requested scopes. Tested redirects and sign-out using Better Auth test sessions. |
| Saving and reopening | Aligned the save action with the version 2 graph. Shared validation covers version 1 drafts and version 2 graphs. Legacy model, memory, limits, tools and GitHub settings survive conversion. Unreadable drafts fail through the query error UI. | All six templates round-tripped. Saved and reopened an edited agent in Chrome. |
| Canvas and editor | Restored positions and handles while taking node data and connections from the definition. Preserved bindings and intentionally removed edges. Prevented duplicate edges, protected edits made during a pending save, handled trimmed names and descriptions, and made the toolbar wrap. | Store tests, custom tool save and reload, desktop Chrome and a 390 × 844 viewport |
| Templates and tools | New PR reviewer agents include PR details and diff tools. New research agents include web search and extraction. The calculator now parses arithmetic without dynamic code execution. Restricted GitHub path and PR inputs and bounded the returned diff, file list, snippets and page content. Added weather error handling. | Catalog and arithmetic tests, provider fixtures, live Open-Meteo lookup |
| Chat API | Rejects malformed JSON, incorrect media types, oversized bodies, invalid workflows and missing or foreign conversations. Checks ownership before writes. Reduces data fetched for unsaved previews. Memory-off skips the history query and memory-on reads the newest 40 messages in chronological order. | Browser API checks for 400, 401, 404, 413 and 415, two isolated users, simulated chat with memory on and off |
| Streaming and cancellation | Handles split UTF-8, CRLF, missing terminal newlines and truncated streams. Cancels on panel unmount, propagates abort signals through the graph and model, and avoids sending raw provider exceptions to the browser. | Stream unit tests, abort and tool-budget checks, Chrome calculator result of 96 for 12 × 8 |
| Custom HTTP | Validates tool settings and duplicate parameter and tool names. Encodes URL values, escapes inserted JSON strings, checks resolved addresses, pins the connection, rejects redirects and truncates successful output to 8,000 characters. Added `ipaddr.js` for IPv4 and IPv6 checks. | Public HTTPS GET, local destination rejection, mocked GET, POST, PUT and DELETE with typed inputs |
| UI and maintenance | Corrected placeholder metadata and blank-agent copy. Added delete failure feedback, removed an unused React import, and replaced redundant effect-driven state with external store subscriptions for media queries and carousel controls. Both carousel event listeners now unsubscribe. | Full ESLint run, type checks, theme toggle in Chrome |
| Cleanup | Removed unused auth client, update hook, highlighting hook and helper, unused canvas conversion functions, unused icon variants, font loading and unused exports. Removed direct Cheerio, Lucide React and Shiki dependencies. Preserved the reusable UI kit, including 47 modules not currently reachable from app entry points, and its mobile hook. | Import scan, TypeScript unused symbol checks and production build |

## Reproducible checks

Run these commands in the project root with Bun and the project dependencies installed.

| Command | Result |
| --- | --- |
| `bunx tsc --noEmit` | Passed |
| `bunx tsc --noEmit --noUnusedLocals --noUnusedParameters` | Passed |
| `bunx eslint .` | Passed. Generated Prisma contract declarations are excluded from linting and still type-checked. New test files were also linted. |
| `bun test --coverage` | 28 passed, 0 failed, 185 assertions across six files. Bun reported 95.28% function and 94.76% line coverage **of the imported modules**. This excludes browser-only paths and other files the test runner did not load. |
| `bun run build` | Passed. All eight static generation tasks finished. |
| `git diff --check` | Passed |

The browser test was a separate one-off harness outside the project. The six Bun test files in `tests/` use fixtures and require no paid API calls. The browser run also covered blank creation, the PR template, custom tool creation and removal, invalid requests, missing agents, canceling deletion, deleting an agent and signing out. Database inspection verified zero remaining conversation and message rows after deleting the test chat's agent. The isolated database needed UTF-8 for the emoji defaults. All 21 schema operations applied successfully. The original migration ref and generated contract files are unchanged.

## Limitations and deployment considerations

- Live GitHub consent, token exchange, private-repository access, OpenAI and Tavily were not exercised. No paid calls were made. The database used synthetic users. The configured deployment and its TLS settings were outside this check.
- GitHub still requests the broad [repo OAuth scope](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps). Built-in tools make read requests. Consider a GitHub App with narrower permissions if read-only repository access is a requirement.
- Custom HTTP requests are restricted to direct public HTTP(S) destinations. Private services and endpoints requiring redirects will fail. The URL checks follow [OWASP guidance for outbound requests](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Headers are saved with the draft and are visible to the owner. Avoid putting credentials there. Model-initiated writes still need an approval policy before use with sensitive services.
- The supported editor topology is one Start, Agent and End. Incomplete drafts can be saved but cannot execute. Previously stored unsupported graphs or invalid custom tool definitions may need repair. Template changes apply only to newly created agents.
- The run endpoint accepts 1 MiB of JSON, up to 20,000 message characters and up to 40 earlier messages in memory. These limits do not measure token use or cap costs. No load test, provider quota test, concurrent multi-tab save test, or exhaustive accessibility and cross-browser audit was performed.
- The existing migration snapshots and db ref do not establish a repeatable production migration path. The isolated test used Prisma database update on a new UTF-8 fixture. No migration was applied to the configured database. The existing secondary package lockfile was left untouched. Use the Bun lockfile for installs.
