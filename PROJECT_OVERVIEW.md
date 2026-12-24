# Agent Builder

**Project overview | 25 December 2026**

[Installation](#23-local-installation-and-setup) · [Security review](SECURITY_REVIEW.md) · [Elevator pitch](#elevator-pitch)

## 1. Project Introduction

Agent Builder is a web application for designing, saving and testing personal AI assistants. Someone who regularly checks pull requests can save a review checklist, attach two GitHub tools and try a change in chat. The same person can keep a separate writing assistant with different instructions and no tools.

## 2. What Is Agent Builder?

An **agent** is a saved set of instructions, a model choice and optional capabilities. A **workflow** describes how a message gets to the agent and where the answer goes. A **tool** is a server function the model can ask to use, such as a calculator. These settings appear together on a visual canvas.

![Agent Builder canvas showing a pull request reviewer](docs/screenshots/builder.png)

## 3. Why Was This Project Built?

The [project README](README.md) describes a recurring task. Each new chat can require the same explanation and the same background research. The product puts those reusable instructions and information sources together so the owner can refine them over multiple trials.

## 4. What Problem Does It Solve?

A developer might ask for correctness checks on Monday and forget to ask for missing tests on Tuesday. A saved reviewer can request both every time. The user can compare the answer with the underlying change and edit the instructions before saving. The user still decides whether the advice is useful.

## 5. Who Can Use This Application?

Anyone with a GitHub account accepted by the configured OAuth application can sign in. Examples include developers, writers, researchers and support staff. The current permission model is individual ownership. There is no team workspace, administrator console or shared-agent role. The sign-in permission includes access to private repositories, so review the consent screen carefully.

## 6. Key Features and Their Purpose

| Feature | What the user can do |
| --- | --- |
| My Agents | List personal agents by most recent update, open an agent or confirm permanent deletion |
| Blank agent and six templates | Start from default settings or a prepared assistant with sample questions |
| Canvas | Move the three nodes, remove or reconnect edges and use zoom controls and a minimap |
| Settings | Change the name, description, node label, instructions, model and GitHub defaults |
| Tools | Add capabilities, edit custom HTTP parameters and remove tools |
| Memory | Include recent turns of the current conversation in the model input |
| Test Chat | Try the current draft, see tool activity and read the answer as it arrives |
| Save | Persist the current configuration and layout, including an unfinished graph |
| Account and theme controls | View the signed-in identity, sign out and switch color themes |

## 7. How the Application Works

The browser holds a working copy. **Save** updates the database. **Test Chat** sends a snapshot of the current canvas, so the test can use edits that have never been saved. A test still creates chat records and can contact real services. Closing a panel cannot undo an external action.

## 8. Complete User Journey

```mermaid
flowchart TD
    S[Sign in with GitHub] --> L[My Agents]
    L --> N[Create Agent]
    N --> B[Start blank or use a template]
    B --> E[Edit the canvas]
    L -->|Open| E
    E --> T[Test Chat]
    T -->|Refine| E
    E -->|Save and go back| L
    L --> D{Confirm deletion?}
    D -->|Cancel| L
    D -->|Delete agent and chats| L
    L --> O[Sign out]
```

1. Visit `/sign-in` and select **Continue with GitHub**. After successful authorization, the app redirects to `/agents`. The root URL has a separate signed-in account bar.
2. Select **Create Agent**. Choose **Start blank** or **Use template**. Creation saves an initial record and opens its builder.
3. Click the Agent node to edit instructions. Use **Tools** to add the calculator or enable memory. A custom tool opens its own settings.
4. Connect Start to Agent and Agent to End. A missing edge can be saved, but testing requires both connections.
5. Open **Test Chat** and type a question or choose a suggested prompt. If there are write tools, examine the methods and destinations before confirming. Canceling leaves the input available.
6. Wait for the final reply or error. Follow up in the same open chat to use memory. Save the draft if the new configuration should persist.
7. **Back** warns about unsaved changes. Reopen a saved agent from the list. Confirming **Delete** also removes its conversations and messages. Sign out from the account menu.

## 9. How AI Agents Work

The server assembles instructions, optional history and the current message. It gives the model a description of the available tools. The model can produce text or request a tool. The server checks the request, calls a matching tool and sends its result back to the model. The final answer can contain mistakes or repeat sensitive information from a tool.

```mermaid
flowchart TD
    A[Message and draft] --> B{Session, ownership, graph and policy valid?}
    B -->|No| R[Return an error]
    B -->|Yes| C[Save user turn and load permitted history]
    C --> D[Call model and stream text]
    D --> E{Tool requested?}
    E -->|Yes| F[Check tool, arguments and limits]
    F -->|Permitted| G[Invoke tool and return result to model]
    G --> D
    E -->|No| H[Save reply and tool status]
    H --> I[Send completion and conversation ID]
    F -->|Blocked| J[Stop or return a tool error]
    D -->|Timeout or failure| J
```

A blank agent starts with `gpt-4o-mini`, no tools, memory off, five tool calls and a 60-second workflow timeout. The web research and PR templates allow ten calls and 120 seconds. The model client requests at most 4,096 tokens per completion. Several completions can happen during one reply.

## 10. How Workflows and Tools Work

[Workflow validation](modules/workflows/lib/schema.ts) accepts a version 2 definition with one node of each type. [Conversion](modules/workflows/lib/migrate-v1.ts) loads earlier version 1 settings into that shape in memory. The definition supplies behavior and edges. The saved layout supplies positions and connector handles. Execution follows one path, **Start → Agent → End**. The model may call tools repeatedly within the middle step. There is no second agent.

| Tool | Purpose and boundaries |
| --- | --- |
| Calculator | Evaluates basic arithmetic using a local parser |
| Weather | Looks up a place and requests current conditions and a three-day Open-Meteo forecast |
| Web Search | Returns up to five Tavily results with short excerpts |
| Read Webpage | Uses Tavily to extract up to 8,000 characters of page text, with an advanced retry if the first lookup has no results |
| GitHub Read File and Search Code | Reads a file or directory and finds matching files |
| GitHub Get PR and Get Diff | Reads pull request information and up to 12,000 characters of changes |
| Custom HTTP | Substitutes typed parameters such as `{{query}}` into a fixed-host URL, headers and JSON. A direct public GET is supported. POST, PUT and DELETE require an approved HTTPS origin and per-message authorization. |

The [registry](modules/tool/lib/registry.ts) supplies the selected tools. Set **both** GitHub owner and repository to constrain the four GitHub tools to that pair. Otherwise the model can select repositories accessible to the user. Custom write confirmation covers one attempt per configured write tool during that reply. The model chooses the actual arguments. Keep sensitive endpoints disabled.

## 11. Real-World Use Cases and Practical Examples

| Template | Example task | What to check |
| --- | --- | --- |
| Support assistant | Ask for help signing in, then clarify which step failed | Memory carries context. Escalation is advice to contact a person. No support ticket is created. |
| Pull request reviewer | Review PR 42 in a configured repository | Compare suggestions to the actual diff. No comment is posted. |
| Writing assistant | Shorten an announcement | Check that dates and commitments survived the edit |
| Travel assistant | Plan a weekend and change the budget | Follow-up context is enabled. It cannot book travel by default. |
| Web research assistant | Compare two product descriptions | Read the cited pages and check the dates |
| Coding helper | Explain a function and suggest unit tests | Run the proposed tests separately. The template has no code execution tool. |

## 12. Frontend and Backend Communication

[React Query hooks](hooks/use-agents.ts) call authenticated server actions for lists, details, creation, saving and deletion. Mutations refresh the relevant queries. The dashboard query cache is keyed by the signed-in user. The auth handler lives at `/api/auth/*`.

Chat sends JSON to `POST /api/agents/{agentId}/runs` with `message`, optional `conversationId` and optional version 2 `definition`. Without a definition the route loads the saved draft. Write tools also require an explicit definition and `approvedWrites` containing their IDs. The stream returns `text_delta`, `tool_started`, `tool_completed` and a terminal `run_completed` or `run_failed` event. Tool events expose names and status. The [API reference](README.md#api) lists response codes.

## 13. System Architecture

```mermaid
flowchart LR
    UI[Browser] -->|Actions| A[Next.js agent actions]
    UI -->|Chat request| R[Run route]
    UI --> AU[Better Auth]
    AU <-->|OAuth| GH[GitHub]
    A --> AU
    R --> AU
    AU --> DB[(PostgreSQL)]
    A --> DB
    R --> DB
    R --> G[LangGraph]
    G <--> M[OpenAI]
    G <--> T[Tool registry]
    T --> GH
    T --> W[Tavily and Open-Meteo]
    T --> P[Public HTTP endpoints]
    R -->|Event stream| UI
```

This is one Next.js application. The server runs each workflow during its HTTP request. The browser handles editing and display. The database holds account and application state. There is no worker queue or separate agent service.

## 14. Technology Stack and Why Each Technology Is Used

| Technology in this checkout | Job |
| --- | --- |
| Next.js 16 App Router, React 19 and TypeScript | Pages, components, typed server actions, route handlers and streamed responses |
| Tailwind CSS 4, shadcn components, Base UI, Hugeicons and next-themes | Styling, controls, icons and theme selection |
| React Flow and Zustand | Interactive nodes and edges and the current editable graph |
| TanStack Query | Data loading, caching and refresh after saves |
| Better Auth and GitHub OAuth | Sign-in, stored sessions and the GitHub connection |
| PostgreSQL and Prisma 8 release candidate | Related records, JSON drafts, owner-scoped queries and transactions |
| Zod | Runtime checks on workflow, API and tool data |
| LangGraph and LangChain | Graph execution, streamed model responses and typed tool calls |
| Bun and ESLint | Package management, automated tests and static checks |

## 15. Database and Data Flow

The [database contract](src/prisma/contract.prisma) contains seven models. `User`, `Session`, `Account` and `Verification` support authentication. `Agent` contains the owner, display details, template information, draft and layout. `Conversation` records the agent, owner and title derived from the first message. `Message` stores a role, content, timestamp and tool metadata.

```mermaid
erDiagram
    User ||--o{ Session : has
    User ||--o{ Account : connects
    User ||--o{ Agent : owns
    Agent ||--o{ Conversation : contains
    Conversation ||--o{ Message : records
```

Conversation creation and the initial user message share a short transaction. A successful assistant reply is written separately after execution. Failed turns can leave a user message with no reply. **Memory off still stores chat messages.** Memory on includes up to 40 recent messages within 60,000 characters from the same conversation. Older records may contain raw tool details saved before this review. New tool metadata records only names and statuses.

## 16. Authentication and Security

The proxy redirects visitors without a session cookie. The server verifies the session and restricts agent operations to the owner. A continued chat must also belong to that agent and user. Model text is rendered as text. The run route checks browser origin, input size, graph shape, execution policy and request frequency.

GitHub sign-in requests the broad `repo` permission, including write access, even though built-in GitHub tools only read. Never paste credentials into a draft. Its headers and body are stored settings visible to its owner. Review [the release blockers](SECURITY_REVIEW.md) before exposing this application to customers.

## 17. AI Models and Third-Party Integrations

Model presets include GPT-4o mini, GPT-4o, GPT-4.1 mini, GPT-4.1 and o3-mini. The editor accepts other model IDs. Availability depends on the configured OpenAI account and server policy. OpenAI receives instructions, prompts, selected context, tool descriptions and results. This can include private source code. GitHub receives repository queries. Tavily receives searches or page URLs. Open-Meteo receives place names and coordinates. A custom service receives the configured request. Model access, service availability and costs depend on the provider.

## 18. Error Handling and Reliability

The dashboard displays loading, empty, missing-record and retry states. Save failures appear in a notification. A malformed request fails before streaming. After streaming starts, the client checks for a terminal event and reports interrupted replies. The runtime propagates cancellation where supported, limits tool calls and gives chat a generic provider failure message. A completed tool badge means the invocation ended, even if the service returned an error.

Each application process currently permits ten starts per minute per user, two active runs per user and one active request per existing conversation. These limits reset on restart. They do not establish a shared spending budget.

## 19. Current Project Status

The core editing and testing workflow runs locally in a production build. The December review exercised Chrome, two temporary accounts, a real PostgreSQL database and a simulated streaming provider. The calculator executed locally. Live GitHub consent, provider quality and production infrastructure still require separate checks.

## 20. Completed and Incomplete Features

| Implemented | Outside the current product |
| --- | --- |
| Personal agent management and six templates | Team roles, sharing and publishing |
| Three-node workflow and test chat | Branching, agent handoffs and scheduled jobs |
| Saved messages and optional context | Browsing or resuming previous chats from a history screen |
| Configurable HTTP tools and run-level confirmation | A credential vault and approval of the final request arguments |
| Per-process execution limits | Durable usage accounting and shared quotas |

## 21. Known Limitations

Concurrent edits can overwrite each other. The list loads all agents owned by the user. Tool output and history can be truncated. A page or repository can contain misleading instructions. Tool access, approved destinations and the data sent to the model need deliberate review. The current application does not offer document uploads, offline execution or guaranteed delivery of an interrupted reply.

## 22. Future Improvements

Recommended priorities are narrower GitHub permissions, protected credential references, explicit data retention rules, shared spending limits, exact-action confirmation and repeatable deployment checks. Later product options include a history browser, draft revisions and more graph types. These are proposals.

## 23. Local Installation and Setup

1. Install Git, a Bun version that reads lockfile v2 and a compatible Node.js version. Bun 1.5.0 read this lockfile. The installed Prisma CLI declares Node `^22.18.0`, `^24.11.0` or `>=26.0.0`. Use a fresh PostgreSQL database. The project config selects PostgreSQL 18 capabilities.
2. From the checkout, run `bun install --frozen-lockfile`. The lockfile contains mirror URLs. Check registry access if installation fails.
3. Copy `.env.example` to `.env`. In PowerShell use `Copy-Item .env.example .env`. Supply the local database URL and credentials privately.
4. Register a development GitHub OAuth app for `http://localhost:3000` with callback `http://localhost:3000/api/auth/callback/github`. Use that exact origin for Better Auth.
5. **Verify the target is the empty local database** before running the following commands. Use a separate migration procedure for existing data.

```sh
bunx prisma db init --no-advance-ref
bunx prisma db verify
bun run dev
```

Open `http://localhost:3000/sign-in`. Try a blank agent with the calculator. A real model request can incur charges even when the calculator itself is local.

## 24. Environment Variables Without Secret Values

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Server and Prisma connection to the intended PostgreSQL database |
| `BETTER_AUTH_URL` | Canonical application origin, including the correct scheme and port |
| `BETTER_AUTH_SECRET` | High-entropy secret for authentication, unique per environment |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Credentials for the registered GitHub OAuth application |
| `OPENAI_API_KEY` | Model access for Test Chat. `OPEN_AI_API_KEY` is a compatibility fallback. |
| `TAVILY_API_KEY` | Needed for web search and webpage extraction |
| `AGENT_ALLOWED_MODELS` | Optional comma-separated model IDs. Empty permits custom IDs. Set an explicit list before launch. |
| `AGENT_WRITE_ORIGINS` | Comma-separated exact HTTPS origins without paths or trailing slashes. Empty blocks workflows that include custom writes. |

Keep secrets server-side and out of source control. Disable optional provider tracing unless its data handling is approved.

## 25. Testing and Deployment Overview

```sh
bun test --coverage
bunx tsc --noEmit
bunx eslint .
bun run build
bun run start
```

Run `bun run contract:emit` after a contract edit. A production server needs compatible Node.js, verified database configuration, HTTPS, a matching OAuth callback and a proxy that streams responses without buffering. The build fetches Google Fonts. Validate timeouts, data recovery, monitoring, provider limits and dependency advisories in staging. The [security report](SECURITY_REVIEW.md) distinguishes automated checks from the separate local browser run.

## How to Explain This Project to a Non-Technical Person

Think of a reusable checklist with a chat window. Suppose you often plan weekend trips. You can save an assistant that asks about dates, remembers your budget during the conversation and checks the weather when you give it that tool. You can try a few questions and adjust its instructions until the answers are helpful. You still decide what to book.

## How to Explain This Project in an Interview

I built Agent Builder to make repeated AI tasks easier to configure and test. A developer reviewing pull requests, for example, can save a checklist, connect GitHub read tools and try the assistant on a particular change.

The editor uses React Flow and Zustand. I keep the workflow definition separate from the layout so moving a node does not change its instructions. Next.js server actions manage saved agents, and a dedicated route streams model text and tool activity. PostgreSQL stores drafts and conversations, with Better Auth identifying the owner.

One challenge was letting people test edits before saving them. The browser sends a snapshot, and the server checks the session, ownership, workflow and tool policy before LangGraph runs it. Another challenge was making memory predictable. The app stores chat records but only includes earlier turns when memory is enabled.

I tested the main flow with a local database, two accounts and a simulated model. The next priorities for a public release are narrower permissions, shared cost controls and stronger protection for integration credentials.

## Elevator Pitch

Agent Builder lets you turn a recurring task into a personal AI assistant. Start with a template, describe what you need and choose tools such as a calculator, web search or GitHub. You can try the assistant in chat, see when it uses a tool and refine the instructions before saving. A developer can reuse the same review checklist every time a pull request comes in.
