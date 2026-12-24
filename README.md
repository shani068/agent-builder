# Agent Builder

**Build a reusable AI assistant on a visual canvas and test it in chat.**

Repeating a task in a fresh chat means explaining your requirements and gathering the same kinds of information each time. Agent Builder saves your instructions alongside the tools that can gather that information. A developer can reuse a review checklist with GitHub access. A researcher can pair source comparison criteria with web search.

Start with a template or a blank agent. Change the instructions, choose tools, and try a question before saving. **Test Chat** shows when the assistant uses a tool and displays its answer as it arrives.

![Pull request reviewer on the visual canvas, with GitHub Get PR and GitHub Get Diff attached to the Agent step](docs/screenshots/builder.png)

[View templates](docs/screenshots/templates.png) · [Inspect agent settings](docs/screenshots/settings.png) · [Run locally](#getting-started)

## Contents

[How it works](#how-it-works) · [Tools](#tools) · [Architecture](#architecture) · [Technology stack](#technology-stack) · [Project structure](#project-structure)

[Getting started](#getting-started) · [Environment variables](#environment-variables) · [API](#api) · [Security and reliability](#security-and-reliability) · [Testing](#testing) · [Deployment](#deployment) · [Current limits](#current-limits)

## How it works

### Example — review a GitHub pull request

1. **Sign in with GitHub.** In **My Agents**, select **Create Agent**. Choose **Use template** on **Pull request reviewer**.
2. **Set the review criteria.** Click the **Agent** block. Edit its instructions, for example, “Focus on changes that could lose data. Suggest a test for each risk.” Keep the default model or enter another OpenAI model ID.
3. **Choose the repository.** Under **GitHub repo defaults**, enter the owner and repository. You can also give the assistant a full pull request URL in chat. Setting both owner and repository restricts GitHub tools to that pair. The template already includes tools for reading the pull request and its code changes.
4. **Try the draft.** Open **Test Chat** and ask, “Review PR #42. Which changes need a regression test?” Substitute a real pull request number you can access. Watch the tool indicators and check the answer against the code.
5. **Refine and save.** Test Chat uses the current canvas, including unsaved edits. Select **Save** to keep the configuration and layout. Reopen it from **My Agents** for the next review.

The review appears in chat. The built-in GitHub tools do not post comments or change the repository.

### Templates and blank agents

The [six templates](lib/templates.ts) include instructions, a welcome message, and sample prompts. Each creates an independent agent.

| Template | What you can try | Initial configuration |
| --- | --- | --- |
| Support assistant | Ask a follow-up about a customer's sign-in problem | Conversation memory |
| Pull request reviewer | Look for risky changes and missing tests | GitHub pull request and diff tools |
| Writing assistant | Shorten an email while keeping the writer's tone | Instructions only |
| Travel assistant | Refine an itinerary as dates and budget change | Conversation memory |
| Web research assistant | Compare sources and identify disagreements | Web Search and Read Webpage |
| Coding helper | Explain a failing function and propose a fix | Instructions only |

A **Blank Agent** starts with `gpt-4o-mini`, memory off, and no tools. Use **Tools** to change what the agent can do.

## Tools

A tool is a function the model can request while answering. The server offers the model only the tools attached to that agent.

| Capability | What it provides | Connection |
| --- | --- | --- |
| Calculator | Arithmetic with parentheses, decimals, and powers | Local arithmetic parser |
| Weather | Current conditions and a three-day forecast for a location | Open-Meteo, no extra key |
| Web Search and Read Webpage | Up to five search results and text extracted from a URL | Tavily API key |
| GitHub Read File and Search Code | File contents, directory listings, and repository code search | Signed-in user's GitHub account |
| GitHub Get PR and Get Diff | Pull request details and up to 12,000 characters of changes | Signed-in user's GitHub account |
| Custom HTTP tools | Calls to a public endpoint using `GET`, `POST`, `PUT`, or `DELETE` | Configure the URL, typed parameters, headers, body, and timeout |

For a custom tool, define a parameter such as `query` and reference it as `{{query}}` in a URL, header, or JSON body. Use a fixed host. Writes require an approved HTTPS origin and confirmation in Test Chat. Each write tool can run once per reply. The model chooses the parameters, so keep sensitive operations disabled.

## Architecture

The browser handles editing and chat. A single Next.js application handles sign-in, saves drafts, and runs agents during the chat request.

```mermaid
flowchart TD
    UI["Browser · My Agents, canvas and Test Chat"]
    UI -->|Sign in| Auth["Better Auth"]
    Auth <-->|OAuth| GitHub["GitHub"]
    UI -->|Load and save| Actions["Agent server actions"]
    UI -->|Message and current draft| Run["Run route"]
    Actions -->|Check session| Auth
    Run -->|Check session| Auth
    Auth --> DB[("PostgreSQL via Prisma")]
    Actions --> DB
    Run <-->|Draft, history and messages| DB
    Run -->|Validated workflow| Graph["LangGraph · Start → Agent → End"]
    Graph <-->|Messages and tool requests| Model["OpenAI via LangChain"]
    Graph <-->|Call and result| Tools["Tool registry"]
    Tools --> GitHub
    Tools --> Services["Tavily, Open-Meteo and custom APIs"]
    Run -->|Stream text and tool events| UI
```

### From draft to reply

- **Editing.** React Flow draws the canvas. Zustand tracks changes in the browser, and TanStack Query refreshes saved data after mutations. The [serializer](modules/builder/lib/serialize.ts) restores positions from the canvas and takes instructions and connections from the workflow definition. This keeps old layout data from replacing newer settings.
- **Validation.** The [workflow loader](modules/workflows/lib/migrate-v1.ts) converts version 1 drafts to the version 2 graph format in memory. A draft can be saved with missing connections. The [runtime validator](modules/runtime/lib/validate-graph.ts) requires exactly one connected **Start → Agent → End** path before execution.
- **Execution.** [LangGraph](modules/runtime/lib/compile-workflow.ts) runs the validated steps. When the model requests a tool, the [agent loop](modules/runtime/lib/run-agent-node.ts) invokes it and returns the result to the model. This repeats until the model finishes or a limit stops the run.
- **Streaming.** The server sends text and tool activity as server-sent events (SSE), a stream of updates over one HTTP response. The [chat client](modules/playground/lib/stream-client.ts) handles split messages and reports an interrupted stream if no final event arrives.

### Stored data

The [Prisma contract](src/prisma/contract.prisma) defines seven models. Better Auth uses `User`, `Session`, `Account`, and `Verification`. A user can own many agents, each with its own conversations and messages.

| Model | Stored data |
| --- | --- |
| `Agent` | Owner, template, display details, starter prompts, workflow definition, and canvas layout |
| `Conversation` | Agent, user ID, timestamps, and a title derived from the first message |
| `Message` | Conversation, role, content, timestamp, and tool events |

**Memory controls what the model sees.** When enabled, the server includes up to 40 previous messages from the same conversation within 60,000 characters. It saves the user message before execution, even with memory off. Successful runs also save the reply and tool names and statuses. Deleting an agent permanently deletes its conversations and messages.

## Technology stack

| Layer | Technology | Role |
| --- | --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript | Pages, server actions, and streaming route handlers |
| Interface | Tailwind CSS 4, shadcn/ui, Base UI, Hugeicons | Styling, accessible UI primitives, and icons |
| Editor and data | React Flow, Zustand, TanStack Query | Canvas interactions, local draft state, and server data |
| AI runtime | LangGraph, LangChain, OpenAI | Workflow execution, model calls, and tool use |
| Identity and validation | Better Auth, GitHub OAuth, Zod | Sessions, GitHub authorization, and input schemas |
| Persistence | PostgreSQL, Prisma ORM 8 release candidate | Relational data and JSONB documents for flexible drafts and tool events |
| Development | Bun, TypeScript, ESLint | Dependencies, scripts, tests, and checks |

## Project structure

```text
app/                    Sign-in, dashboard, builder pages, and API routes
components/             Shared UI and query, theme, and tooltip providers
hooks/                  Client hooks for agent data and mutations
lib/                    Auth configuration, agent defaults, and templates
modules/
  agents/               Agent management and draft persistence
  auth/                 Sign-in, sign-out, and session checks
  builder/              Canvas, settings, tool editor, and draft state
  playground/           Test Chat and stream reader
  workflows/            Definition schemas and legacy draft conversion
  runtime/              Graph validation, compilation, and execution
  tool/                 Tool registry, integrations, and HTTP safeguards
src/prisma/             Contract, generated types and JSON, database client
migrations/             Contract snapshots and database reference
tests/                  Bun test suites
```

## Getting started

### 1. Prepare the prerequisites

- Git, Bun with lockfile v2 support (tested with 1.5.0), and Node.js. The locked Prisma CLI supports Node.js `^22.18.0`, `^24.11.0`, or `>=26.0.0`.
- An empty PostgreSQL database and a role that can create schemas and tables. The [project setup guide](prisma-8.md) specifies PostgreSQL 15 or newer. [Prisma configuration](prisma.config.ts) uses the PostgreSQL 18 capability set.
- A GitHub OAuth app for sign-in. Add an OpenAI API key to run chats and a Tavily key if you want web research.

### 2. Clone and install

The commands below select the branch containing the builder and runtime described here.

```sh
git clone --branch feat/github-sign-in https://github.com/shani068/agent-builder.git
cd agent-builder
bun install --frozen-lockfile
```

If installation stalls, check that your network can reach `registry.npmmirror.com`. The [Bun lockfile](bun.lock) points to this registry for packages including Next.js.

### 3. Configure sign-in and environment variables

Copy [`.env.example`](.env.example) to `.env` in the project root. In a fresh clone, use `cp .env.example .env` on macOS or Linux, or `Copy-Item .env.example .env` in PowerShell.

[Register a GitHub OAuth app](https://github.com/settings/applications/new) with these local settings. The callback is where GitHub sends the browser after authorization. See [Better Auth's GitHub guide](https://better-auth.com/docs/authentication/github).

| GitHub field | Local value |
| --- | --- |
| Homepage URL | `http://localhost:3000` |
| Authorization callback URL | `http://localhost:3000/api/auth/callback/github` |

> [!IMPORTANT]
> Sign-in requests GitHub's [`repo` scope](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), which includes read and write access to private repositories. This permission applies at sign-in even if you never add a GitHub tool.

### Environment variables

Replace the placeholders locally. Keep credentials in the server environment and out of version control.

| Variable | Needed for | Example value |
| --- | --- | --- |
| `DATABASE_URL` | Prisma CLI and application data | `postgresql://USER:PASSWORD@localhost:5432/agent_builder` |
| `BETTER_AUTH_URL` | Application origin for sign-in | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | Signing and protecting auth data | `<generated-random-secret>` |
| `GITHUB_CLIENT_ID` | GitHub sign-in | `<oauth-client-id>` |
| `GITHUB_CLIENT_SECRET` | GitHub sign-in | `<oauth-client-secret>` |
| `OPENAI_API_KEY` | Every model run, including Test Chat | `<openai-api-key>` |
| `TAVILY_API_KEY` | Optional, only for Web Search and Read Webpage | `<tavily-api-key>` |
| `AGENT_ALLOWED_MODELS` | Optional comma-separated model allowlist. Blank allows custom model IDs | `gpt-4o-mini` |
| `AGENT_WRITE_ORIGINS` | Comma-separated exact HTTPS origins for custom writes. Blank disables writes | `https://example.invalid` |

Generate a fresh `BETTER_AUTH_SECRET` locally with `openssl rand -base64 32` or the [Better Auth secret generator](https://better-auth.com/docs/installation). The runtime also accepts `OPEN_AI_API_KEY` as a fallback when `OPENAI_API_KEY` is empty.

### 4. Initialize the database

Create the database named in `DATABASE_URL` with your PostgreSQL host or local database tools. Check that the URL points to the intended empty development database, then run the following from the repository root.

```sh
bunx prisma db init --no-advance-ref
bunx prisma db verify
```

The first command creates tables and records the contract signature. The flag leaves the repository's migration reference unchanged. The second command checks the signature and schema. The generated contract files are committed. After editing `src/prisma/contract.prisma`, regenerate them with `bun run contract:emit`.

### 5. Start the app

```sh
bun run dev
```

Open [localhost:3000/sign-in](http://localhost:3000/sign-in) and select **Continue with GitHub**. For a quick check, create a **Writing assistant**, open **Test Chat**, and ask it to shorten a sentence. This exercises the model without using any extra tools.

## API

Agent creation, listing, editing, and deletion use authenticated [Next.js server actions](modules/agents/actions/index.ts). The app exposes two HTTP route handlers.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/auth/*` | [Better Auth](app/api/auth/%5B...all%5D/route.ts) handles sessions and GitHub OAuth, including the callback. |
| `POST` | `/api/agents/{agentId}/runs` | [Run an agent](app/api/agents/%5BagentId%5D/runs/route.ts) owned by the signed-in user and stream the response. |

### Run an agent

Send the session cookie and `Content-Type: application/json`. The smallest request uses a saved draft without write tools and starts a new conversation.

```json
{
  "message": "Rewrite this in plain English: We will initiate the review tomorrow."
}
```

- `message` is required and must contain 1–20,000 characters after trimming.
- `conversationId` continues a conversation belonging to the same user and agent.
- `definition` supplies a [version 2 workflow](modules/workflows/lib/schema.ts) for this run only. Test Chat sends this field so the user can test edits before saving.
- `approvedWrites` lists the custom write tool IDs the owner approved for this message. Write tools also require the explicit `definition` and a server-approved origin.

The response uses `text/event-stream`. Each `data:` line contains a JSON object with a `type` field.

| Event | Other fields | Meaning |
| --- | --- | --- |
| `text_delta` | `text` | Append part of the assistant reply. |
| `tool_started` | `tool` | A tool call began. |
| `tool_completed` | `tool` | The tool returned a result, which can include an error. |
| `run_completed` | `conversationId` | The server saved the reply. Keep this ID for follow-ups. |
| `run_failed` | `error`, `conversationId` | Execution failed after streaming began. |

Before streaming, the server can return `400` for invalid input or wiring, `401` for a missing session, `404` for an unavailable agent or conversation, `413` for a body over 1 MiB, `415` for a non-JSON content type, `403` for a policy denial, `429` for an active conversation or run limit, or `503` if conversation setup fails. Check the final event as well as the HTTP status.

## Security and reliability

- **Ownership.** [The proxy](proxy.ts) redirects visitors without a session cookie and sets browser security headers on matched pages. Server actions and the run route verify the session and scope data access to the signed-in user.
- **Execution limits.** Blank agents allow five tool calls and 60 seconds per run. The reviewer and web research templates allow ten calls and 120 seconds. Each server process permits ten starts per minute and two simultaneous runs per user. Only one can use a given existing conversation at once. The runtime passes timeout and cancellation signals through the workflow and hides raw provider exceptions from chat.
- **Custom endpoints.** The [HTTP client](modules/tool/lib/public-http.ts) checks resolved addresses, connects to a checked public address, rejects redirects, and limits response text to 8,000 characters. Custom headers and bodies are part of the draft. Avoid embedding secrets in them.
- **Data sharing.** The model receives instructions, prompts, any included history, and tool results. These can include private code. Review what an agent can access before testing it with sensitive data.

## Testing

```sh
bun test
bunx tsc --noEmit
bun run lint
```

The [Bun tests](tests/) cover template conversion, canvas edits, ownership checks, invalid workflows, tool calls, execution limits, cancellation, and stream parsing. They use test doubles for the database and external providers. The runtime tests also exercise LangGraph with the real calculator.

To check persistence manually, change an agent's instructions, save, and reopen it from **My Agents**. Then edit the instructions again and try **Test Chat** before saving. The chat should use the new draft while the saved configuration stays unchanged.

## Deployment

The [package scripts](package.json) build and serve a Next.js Node.js application. It needs a running server for sessions, database access, tool calls, and streaming.

1. Install dependencies with the lockfile and configure the [environment variables](#environment-variables) on the host. Use the public HTTPS origin for `BETTER_AUTH_URL` and that same origin followed by `/api/auth/callback/github` in GitHub.
2. Provision PostgreSQL and verify its schema. The repository contains snapshots and a database reference. For an existing database, review schema changes separately before deploying.
3. Build and start the server. The [root layout](app/layout.tsx) uses `next/font` for Inter and Geist Mono, so the build environment needs access to Google Fonts.

```sh
bun run build
bun run start
```

Configure any reverse proxy to forward streaming responses without buffering and allow enough time for agent runs. See the [Next.js deployment guide](https://nextjs.org/docs/app/getting-started/deploying) for hosting options.

## Current limits

- Each runnable workflow has one agent. Branching, loops between nodes, and multi-agent handoffs are outside the current editor and runtime.
- The model provider is OpenAI. A custom model ID still goes through the OpenAI client.
- Test chats are stored, but the interface has no history browser to reopen earlier conversations.
- Runs execute during a signed-in request. There is no background scheduler or public agent publishing flow.

## Author

[shani068](https://github.com/shani068)
