# Agent Builder pre-production security review

**25 December 2026 · NOT READY FOR PRODUCTION**

Baseline `2c6ee17` on `feat/github-sign-in`. Findings describe the repository and the local working tree. Line numbers refer to the reviewed tree after fixes. This review does not certify compliance.

## Executive summary

An owner can create an agent, save it, reopen it and test a draft in the built application. In local Chrome tests a second account could neither open nor run the first account's agent. Deleting the test agent removed its conversations and messages. Model responses came from a local fixture.

**Hold the public launch.** Sign-in requests broad GitHub permissions. The application can store reusable credentials and combine private data with external tools. A local request limiter cannot enforce an account-wide spending budget. The developer toolchain also has unresolved package advisories. Keep custom writes disabled and use only synthetic or approved data during further testing.

| Severity | Identified | Fixed | Partially mitigated | Open |
| --- | ---: | ---: | ---: | ---: |
| Critical | 0 | 0 | 0 | 0 |
| High | 7 | 1 | 2 | 4 |
| Medium | 10 | 7 | 0 | 3 |
| Low | 3 | 1 | 0 | 2 |
| **Total** | **20** | **9** | **2** | **9** |

Eleven findings remain, including both partial mitigations. Each row below describes one control or engineering issue. The dependency row groups matching advisories for one installed package. Severity reflects potential impact in a shared, internet-facing deployment. A design gap is distinguished from a reproduced error. No breach or misuse of real data was observed or simulated.

## Scope and method

- Inventoried **334 tracked files** at the baseline. Of these, 156 were skill resources under `.agents` and `.claude`. The other 178 included application code, tests, configuration, documentation, database artifacts and assets.
- Parsed **140 non-generated TS, TSX and MJS files**, including six original tests, using the TypeScript compiler. The scan visited 863 function-like declarations with bodies and 542 module references. Entry-point traversal reached 84 files. Type checking and linting complemented manual review of routes, UI state, auth, data access, drafts, graphs, provider clients, tools, configuration and tests. Two new source/test files were added.
- Imported all 64 UI modules in Bun, enumerating 387 exports. This checks loading. It does not exercise every interaction. Generated declarations, historical snapshots, assets, mirrored skills and the unused UI kit received inventory or automated checks rather than exhaustive manual review. Installed dependencies received targeted source checks and registry review. Local secrets were excluded from the report.
- Reviewed the existing README, area guidance, contract, migration layout, test fixtures and [earlier review](docs/code-review.md). Earlier results were treated as historical context. The browser and database results below are from this review.
- Used the [OWASP Top 10](https://owasp.org/Top10/2025/) and [ASVS](https://asvs.owasp.org/) to organize authentication, access, validation, configuration and failure-handling checks. Applied [API resource-consumption guidance](https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/) to request and model limits. Applied [prompt injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), [excessive agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/) and the [Agentic Security Initiative](https://genai.owasp.org/initiatives/agentic-security-initiative/) to tools, memory and external content. This was a defensive implementation review with ordinary local functional tests. No live service penetration testing or full ASVS attestation was performed.

## Overall security assessment

The application has four important trust boundaries.

| Boundary | Enforced today | Residual concern |
| --- | --- | --- |
| Browser to server | Session lookup, user-scoped records, validation, request size and origin checks | An owner can supply an unsaved definition. A saved draft alone cannot serve as an authorization policy. |
| Server to database | Typed ORM access, foreign keys, cascade deletion and a short transaction for conversation setup | Secret lifecycle, retention, deployment privileges and conflicting edits |
| Model to tools | Registry, schemas, graph validation, call limits, repository restrictions and write policy | Model-supplied arguments and untrusted external text can still influence decisions |
| Server to providers | Server-side keys, bounded requests and restricted custom network destinations | Provider data handling, data movement between tools, spending and operations across replicas |

## Confirmed findings and remediation

### High

| ID and status | Evidence | Impact and action |
| --- | --- | --- |
| H1 · Open | `lib/auth.ts:6–14`, `app/(auth)/sign-in/_components/sign-in-card.tsx:60–66` | Every login asks for GitHub `repo`, including private write authority. Built-in tools read only. A compromised grant would have broader permissions than the feature needs. Separate login from opt-in repository authorization, use selected repositories and read-only GitHub App permissions, then revoke superseded grants. |
| H2 · Open | `src/prisma/contract.prisma:34–50,95–112`, `modules/tool/lib/github/token.ts:3–8`, `modules/agents/actions/index.ts:32–38`, `modules/builder/lib/custom-tool.ts:18–30` | The server reads a reusable OAuth token directly. Custom headers and request bodies are editable draft data returned to the owner. No application-level vault or encrypted-token migration was found. New UI saves omit duplicate node configuration from layout, but the definition still contains user-entered values. Use managed secret references, rotate existing credentials and test migration and revocation. Database storage encryption was not verifiable here. |
| H3 · Partial | `modules/runtime/lib/run-policy.ts:3–35`, `modules/runtime/lib/run-agent-node.ts:40–66,75–125`, `app/api/agents/[agentId]/runs/route.ts:104–110,194–197` | Previously there was no per-user run limiter or explicit completion cap. Added ten starts per rolling minute, two active runs per user, one per existing conversation, a model allowlist option, 4,096 requested completion tokens per model turn, one configured retry, 60,000 characters of history and 32,000 of accumulated answer text. Verified HTTP 429 locally. Each process has independent state. Add shared admission control, daily token and cost budgets, provider caps, cancellation metrics and alerts. |
| H4 · Partial | `modules/playground/components/chat-panel.tsx:55–84`, `modules/runtime/lib/run-policy.ts:35–43`, `modules/runtime/lib/run-agent-node.ts:50–53,115–118`, `app/api/agents/[agentId]/runs/route.ts:92–93` | A preview could previously invoke custom writes without confirmation. POST, PUT and DELETE now require a configured exact HTTPS origin, an explicit draft and approved tool IDs. The UI shows methods and origins. Each write tool can be attempted once per reply. An authenticated client supplies the approval list. This does not prove human review of final parameters or prevent replay across runs. Leave the origin list empty for sensitive operations until approval binds the exact action, arguments, identity and expiry and downstream requests are idempotent. |
| H5 · Fixed | `modules/tool/lib/github/client.ts:57–69`, `modules/tool/lib/github/index.ts:27–38,64–85,99–108,137–147`, `modules/builder/components/github-settings.tsx:25–28` | The configured repository could be overridden by model arguments or a PR URL. When both fields are set, the server now checks the pair for all four tools, rejects conflicting search qualifiers and filters results by repository. Mocked tests verified no requests for mismatched pairs. Leaving either field blank still allows selection within the OAuth grant. The pair belongs to the submitted draft, so it cannot substitute for organization-level restrictions. |
| H6 · Open | `bun.lock:1766`, `package.json:60` Prisma CLI dev dependency | Registry audit matched 22 advisories to transitive `tar@7.5.24`. The observed dependency path is build tooling. Application request handling did not show an archive feature. Upgrade and test the owning tooling chain in an isolated install and rerun audit before release. See dependency review. |
| H7 · Open | `modules/tool/lib/registry.ts:25–51`, `modules/runtime/lib/run-agent-node.ts:60–67,109–135`, `modules/tool/lib/custom-http.ts:33–65` | A workflow can combine private repository reads, web content and outward-facing tools. The model can use earlier results to choose new arguments. The added reminder to distrust external content is only guidance. Require independent server policy for permitted tool combinations, data classes and destinations. Prevent private context from being forwarded to unrelated tools. Gate GET destinations too. |

### Medium

| ID and status | Evidence | Impact and action |
| --- | --- | --- |
| M1 · Fixed | `app/api/agents/[agentId]/runs/route.ts:140–181`, `modules/playground/lib/stream-client.ts:3–11`, `modules/builder/components/agent-builder.tsx:79–90` | Raw tool inputs and results were sent to chat and copied into message metadata. The route now emits and stores only tool names and state. The browser saves layout fields separately. PostgreSQL and stream checks verified the new shape. Text answers can still quote results. Assess older rows under M9. |
| M2 · Fixed | `components/providers/provider.tsx:7–18`, `app/(dashboard)/layout.tsx:14–43`, `modules/builder/components/agent-builder.tsx:57–60` | A root query cache used non-user-specific agent keys. A reused browser tree could retain stale account data. The authenticated dashboard now creates a query provider keyed by user, and the canvas initializes before paint. Separate accounts passed isolation checks. No previous cross-account disclosure was demonstrated. Same-tab identity changes and restored pages warrant further testing. |
| M3 · Fixed | `modules/workflows/lib/schema.ts:11–36`, `modules/runtime/lib/run-agent-node.ts:87–126` | Custom and built-in identities could disagree, and the runtime could accept incomplete model output or treat an unknown tool as a normal result. Require unique matching IDs, reject invalid tool calls, unknown tools, excessive arguments and length-truncated replies. Typed tool schemas still validate arguments. Regression tests cover identity conflicts and model failures. |
| M4 · Fixed | `app/api/agents/[agentId]/runs/route.ts:21–36,201–207` | The custom POST handler lacked an explicit browser origin decision. It now rejects cross-site fetch metadata or a supplied origin that differs from the canonical origin. A mismatched origin returned 403 in the local app. Requests without Origin still require authentication and JSON. Stream responses explicitly disable MIME sniffing and proxy buffering where supported. |
| M5 · Fixed | `modules/builder/lib/custom-tool.ts:4–31`, `modules/tool/lib/custom-http.ts:13–64` | String substitution could change the JSON type of a bare placeholder. Repetitions could greatly increase request size. Quoted substitutions are escaped, bare values are JSON-serialized by type and string, header and estimated expansion limits apply before sending. Mocked tests cover strings, numbers, booleans and excessive expansion. The estimate is a character budget, not a wire-byte limit. |
| M6 · Fixed | `app/api/agents/[agentId]/runs/route.ts:112–139` | Creating a conversation and writing its first user message were separate commits. A failed message write could leave an empty conversation. Both now run inside one transaction, which ends before model work. Setup failures return a generic 503 and free the reservation. The normal path passed against PostgreSQL. No forced database outage was run. |
| M7 · Open | `modules/agents/actions/index.ts:124–159,194–213`, `modules/builder/components/agent-builder.tsx:73–102` | Saving matches owner and ID without a revision condition. Two tabs can overwrite each other's edits. Compare a revision or update timestamp atomically and show conflicts. Add idempotent creation and retry semantics. The existing local pending flag only coordinates that view. |
| M8 · Open | `proxy.ts:10–31,50–62`, `next.config.ts:10–16` | Production script policy permits inline JavaScript. This weakens containment if unsafe markup reaches the page. The installed Next.js CSP guide describes a conflict between nonce-based CSP and partial prerendering. Test an enforceable policy in report-only mode before changing rendering. Verify header coverage at the edge, including API errors and routes outside the proxy matcher. |
| M9 · Open | `src/prisma/contract.prisma:68–94`, `app/api/agents/[agentId]/runs/route.ts:115–138,174–197`, `modules/auth/actions/index.ts:11–36` | Messages and first-message titles persist even with memory off. There is no time-based cleanup or dedicated durable security audit record for failures and approvals. Define retention, restrict log access, review historic tool payloads, audit redacted outcomes and test deletion including backups. Never record credentials or prompt bodies in operational logs. |
| M10 · Fixed | `modules/tool/lib/web-search.ts:13–23`, `modules/tool/lib/read-webpage.ts:13–43` | Web tools relied on provider defaults and extraction could repeat after cancellation or return provider error text. Added 15-second per-attempt timeouts, a cancellation check before retry, capped search results, URL checks and a generic extraction failure. Stub tests covered successful fallback. Actual network deadlines remain unmeasured. |

### Low

| ID and status | Evidence | Impact and action |
| --- | --- | --- |
| L1 · Fixed | `modules/runtime/lib/validate-graph.ts:3–21`, `modules/runtime/lib/compile-workflow.ts:25–66`, `modules/runtime/lib/run-agent.ts:18–27` | A budget of two could admit a three-node graph because only the agent step checked the count. The fixed topology is now checked before execution. Removed redundant runtime counter state. Two-step rejection and three-step acceptance are tested. |
| L2 · Open | `modules/agents/actions/index.ts:23–30`, `app/api/agents/[agentId]/runs/route.ts:121–125`, `src/prisma/contract.prisma:92,112` | The agent list loads every record for the user. Existing indexes cover owner and conversation IDs. Measure realistic list and recent-message plans, then paginate and evaluate composite indexes for the sort keys. No slow-query claim is made. |
| L3 · Open | `package.json:5–11`, `bun.lock:2`, `package-lock.json:1–6` | The project has two lockfiles and no declared formatter command. Default Prettier reported widespread differences. Pin the supported Bun and formatting versions, settle lockfile policy and format in a dedicated change. Avoid a broad rewrite in this review. |

## Frontend security review

- The app renders user and model messages as React text in `modules/playground/components/chat-panel.tsx:128–158`. No Markdown or arbitrary HTML rendering was found on the chat path. The reusable `components/ui/chart.tsx:91–107` creates CSS via raw markup and is outside the current entry graph. Keep its color and selector configuration developer-controlled.
- Login and sign-out use server actions. Dashboard data access is checked again on the server. The proxy cookie check serves as early navigation control. Client code holds editable drafts in memory. No app-owned browser storage of OAuth or provider keys was found. A UI sidebar helper writes a preference cookie and the theme library manages appearance preferences.
- Matched pages set CSP, frame denial, MIME protection, referrer and permissions policy, and production HSTS. The anonymous redirect carried the expected frame restriction in the local HTTP test. HTTPS enforcement and actual public headers need staging checks. The production CSP permits inline styles and scripts. No third-party script tag, end-user upload endpoint or download handler was found. Avatars and build-time fonts involve external providers.
- Chat handles malformed or incomplete events, aborts the active request on component cleanup and suppresses HTTP 5xx details. Query and mutation views have retry, error, empty and pending controls. Manual coverage of every visual state, accessibility and browser variation remains incomplete.

## Backend security review

- Better Auth serves GET and POST under `app/api/auth/[...all]/route.ts:1–4`. GitHub OAuth is the configured sign-in method. There is no application password flow, password hashing implementation, public webhook or NoSQL database to assess. The installed Better Auth context defaults to a seven-day session lifetime, one-day update interval and in-memory production auth request limiting. Confirm actual HTTPS cookie flags and trusted proxy behavior on the deployment.
- Server actions use framework origin protections and session helpers. The run route requires a session, JSON, a body at most 1 MiB and a trimmed message of 1–20,000 characters. It checks size while reading, scopes the agent by user and checks conversation ID, user and agent together. There is no general cross-origin API policy allowing arbitrary websites.
- Agent updates explicitly select editable fields, validate workflow versions and constrain canvas size. ORM predicates use typed values. No application query built by concatenating user SQL was found. Access is owner-based. There are no distinct team roles. Operations such as sign-out invalidate the session. They do not independently revoke the GitHub grant.
- The custom HTTP client checks public addresses, fixes the connection to a checked address, rejects redirects and limits returned text (`modules/tool/lib/public-http.ts:13–60`). HTTP GET still permits unencrypted transit. Deploy an independent outbound network policy. The remote Tavily service handles webpage retrieval separately.
- A short transaction protects conversation setup. Provider failure can still leave a stored user turn. A database or authentication failure outside the transaction relies on framework error handling. Centralized redacted telemetry and load-tested timeouts are outstanding. Provision separate migration and runtime database roles and verify TLS, connection limits and recovery procedures.

## AI agent security review

The graph accepts one Start, one Agent and one End. Disconnected drafts can be saved. Only the exact path runs. No multi-agent communication, file ingestion, arbitrary code interpreter or background execution is implemented. The calculator uses a bounded arithmetic parser. Legacy definitions are converted in memory. Tool membership and parameters are checked on the server. A configured model list can restrict execution. Without it, users can request other model IDs using the deployment's OpenAI account.

Direct prompts and indirect content from repositories, HTTP results or webpages remain untrusted. Reminder text cannot enforce data separation. The model receives instructions, tool descriptions, prior context when enabled, and tool output. Keep secrets out of all of these. Token and character limits reduce exposure but do not establish a maximum bill for a multi-turn workflow. The schema still permits up to 50 tool calls and a ten-minute timeout. A custom GET should be permitted only for services that actually honor read-only semantics.

The app propagates abort signals to the graph, model, weather and custom HTTP client. The GitHub client uses its own 15-second timeout. Tavily has per-attempt deadlines. A provider might finish work after a browser disconnect. Verify provider retry behavior, tracing configuration, consent and data residency independently.

## Code quality and maintenance

Typed workflow schemas, a single server tool registry, separate layout serialization and owner-filtered actions make the main paths reasonably easy to follow. The remaining use of assertions around flexible canvas data and external JSON would benefit from small response schemas at provider boundaries. The chat panel updates on every text chunk and scrolls on message changes. Measure long transcripts before introducing batching or virtualization.

No source files or direct dependencies were removed. The 47 UI modules outside the application import graph and their mobile helper are reusable components. CSS imports account for shadcn and animation packages. The database provider declares the lower-level Prisma packages, PostgreSQL driver, types and Temporal package as peers. The obsolete graph step counter was removed. No unrelated UI, generated database files or migrations were rewritten.

### Changed files

Paths sharing a directory are grouped below. Each name identifies a file in the working tree.

| Files | Purpose |
| --- | --- |
| `.env.example`, `README.md` | Optional server policies, run API, consent, limits and event format |
| `app/(dashboard)/layout.tsx`, `components/providers/provider.tsx` | Scope the query client to the authenticated dashboard |
| `app/api/agents/[agentId]/runs/route.ts` | Browser origin, policy checks, concurrency, transactional setup, safe metadata and stream cleanup |
| `modules/builder/components/agent-builder.tsx`, `modules/builder/components/github-settings.tsx`, `modules/builder/lib/custom-tool.ts` | Layout-only save, pre-paint initialization, repository scope disclosure and bounded custom fields |
| `modules/playground/components/chat-panel.tsx`, `modules/playground/lib/stream-client.ts` | Confirmation and updated request and event types |
| `modules/runtime/lib/` with `compile-workflow.ts`, `run-agent-node.ts`, `run-agent.ts`, `run-policy.ts`, `validate-graph.ts` | Admission, model and tool budgets, output handling and graph validation |
| `modules/tool/lib/` with `custom-http.ts`, `github/client.ts`, `github/index.ts`, `read-webpage.ts`, `web-search.ts` | Safer requests, repository constraints, bounded extraction and search |
| `modules/workflows/lib/schema.ts` | Distinct tool IDs and consistent configurations |
| `tests/` with `custom-http.test.mjs`, `integrations.test.mjs`, `run-policy.test.mjs`, `runtime.test.mjs` | Nine additional regression cases and updated fixtures |
| `PROJECT_OVERVIEW.md`, `SECURITY_REVIEW.md` | Product guide, engineering assessment and verification record |

### Compatibility changes

Custom write workflows now fail closed until an operator sets `AGENT_WRITE_ORIGINS` to exact HTTPS origins and the caller explicitly supplies the definition and approvals. Write tools can execute once each per reply. A configured GitHub pair now limits selection. Custom configurations with mismatched IDs, duplicate IDs, oversized fields or fewer than three graph steps may require edits. Tool events no longer carry raw arguments and results. API consumers must handle 403, 429 and 503 responses. The optional model allowlist and reply budgets can restrict previously unrestricted runs. No database schema change is required.

## Dependency review

Bun 1.3.13 could execute installed scripts but reported `UnknownLockfileVersion` for the v2 lock. Bun 1.5.0 completed `bun audit --json` and `bun outdated` against the public registry. A local semver comparison confirmed the advisory matches for `tar@7.5.24`. The observed path from `bun why tar` includes the Prisma CLI's compute dependencies and `@mapbox/node-pre-gyp@2.0.3`, which requests `tar ^7.4.0`. The audit included [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) and [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p). The affected ranges include versions below 8. Forcing a major override without compatibility evidence could break installation. No archive handling was observed in the app UI or run route. Review the build pipeline and production dependency inventory separately.

The outdated check also reported newer Next.js, LangChain, Base UI and Prisma releases. Update Next.js with its lint configuration, and evaluate Prisma as a coordinated adapter, CLI, runtime and contract upgrade. Version age alone is not evidence of a security defect. No dependency changes were made. A fresh locked install on a clean deployment image remains outstanding.

## Functional testing results

| Check | Result and scope |
| --- | --- |
| `bun test --coverage` | **37 passed, 0 failed, 0 skipped**, 210 assertions across seven files. The original 28 tests also passed in a separate run. Coverage applies only to imported modules. |
| `bunx tsc --noEmit` and an additional run with `--noUnusedLocals --noUnusedParameters` | Both passed |
| `bunx eslint .` and `git diff --check` | Passed |
| Default Prettier check across application code, CSS, configs and tests | **Failed** on 129 of 143 files. Under the same LF normalization, the original commit had 123 flagged files out of 141 and the reviewed tree had 125 out of 143. No repository-wide formatting was applied. |
| `bun run build` | **Passed** with Next.js 16.5.1, Turbopack, Cache Components and all eight static generation tasks. Used fixture environment settings. |
| Prisma bootstrap and verification | A new UTF-8 PostgreSQL 19 instance on loopback passed `bunx prisma db init --no-advance-ref` and `bunx prisma db verify`. The signature and schema matched. No production data, migration history or tracked contract was changed. |
| Browser and API | **Passed** the separate local headless Chrome harness below using the built server, synthetic Better Auth test sessions and real Prisma queries. |
| Provider tests | Local OpenAI-compatible SSE fixture and real LangGraph calculator. GitHub, weather, Tavily and custom HTTP behavior exercised with stubs. No paid model generation or real external write. |
| Dependency advisory gate | **Failed** for the transitive package described above. Outdated inventory completed. |

### Browser evidence

The separate, temporary harness was outside the committed test suite. It used two new users, separate cookie contexts and an isolated database. Browser requests to outside services were blocked. A second run expanded the first run's coverage.

1. Checked anonymous redirect, frame protection, 401 for anonymous runs, signed-in empty state and theme toggle. Intercepted the outbound GitHub authorization request and observed state and the requested scope. No consent or code exchange took place.
2. Created a blank agent, edited the name, added the calculator and memory, saved and reloaded. Verified the owner, draft and layout in PostgreSQL. Created a PR template and saved an added custom tool.
3. A different user saw an empty list, a missing-agent screen and HTTP 404 for the first user's run. A conversation from another agent was refused. Checked malformed JSON, blank input, invalid topology, wrong media type, oversized request, missing conversation and denied browser origin.
4. Ran unsaved instructions through Test Chat. The fixture requested the real calculator for 12 × 8 and the browser displayed 96. The saved instructions remained unchanged. Checked memory on/off, response cap configuration, metadata in PostgreSQL and SSE, and generic handling of a simulated provider failure.
5. Confirmed denial of an unapproved write and cancellation of the browser confirmation without a model call. A saved write workflow without explicit approval was refused. A separate unit test covered a repeated write attempt using a mocked HTTP client.
6. Canceled deletion, confirmed deletion and queried the database for the absence of associated chats and messages. Signed out and confirmed that the old session received 401. Ten accepted requests for the second user were followed by 429.
7. Stopped the temporary server, browser, model fixture and PostgreSQL instance. The isolated database files remain in the local temporary directory. The one-off browser harness was removed.

## Checks that could not be completed

- Live GitHub consent, token exchange, private repository integration, expiry and provider-side revocation. No live OpenAI, Tavily, weather or external write evaluation.
- Real staging infrastructure, runtime role privileges, TLS validation, cookie transport on the deployed domain, CDN caching and buffering, managed secrets, provider retention and production logging.
- Multi-instance rate enforcement, load and soak tests, multi-tab save conflicts, forced database rollback or recovery, backup restoration and migration of an existing populated database.
- Every visual loading and error state, assistive technology, all browsers, every UI primitive and all provider response variants. The browser run was a local check, not an installed CI suite.
- A clean reproducible dependency install, a major-version toolchain remediation and a full independent security assessment. The local browser harness used Node 22.14 with experimental TypeScript stripping. Validate the complete deployment on a Node version supported by the installed Prisma CLI.

## Production readiness checklist

### Release blockers

- [ ] Separate login from repository access and verify narrowly scoped grants. [GitHub's scope reference](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) explains the current permission.
- [ ] Protect reusable credentials outside editable JSON. Rotate existing secrets, review old chat metadata and define deletion and backup retention.
- [ ] Enforce a shared per-user and global spending budget. Set `AGENT_ALLOWED_MODELS`, monitor consumption and test parallel replicas.
- [ ] Restrict external destinations and incompatible tool combinations. Keep write origins empty until the final-action approval and replay controls have been verified.
- [ ] Resolve the toolchain advisories, complete a clean frozen install and verify the runtime dependency inventory.
- [ ] Verify TLS, cookies, proxy behavior, database permissions, restore procedure, migration plan, redacted monitoring and provider contracts in staging.

### Engineering follow-up

- [x] Build, type-check, lint, run regression tests and verify the main browser workflow locally.
- [x] Test user isolation, sign-out, graph rejection, denied writes, minimized tool events and local throttling.
- [ ] Add edit conflict protection and repeatable browser tests to CI.
- [ ] Test stronger CSP, list pagination, database plans, accessibility and a pinned formatting baseline.

The local evidence supports further controlled development with synthetic data. Reassess the public launch after the release blockers are closed and independently verified.
