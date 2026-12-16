# REPLO

A workout tracker for resistance training, with an AI coach that remembers you.
Build reusable routines, run live sessions set by set, review your history, and
talk to **Coach** — an in-app assistant grounded in your real training data.

REPLO is also a playground for **AI product engineering**: streaming tool-use,
context engineering (rolling summarisation, persistent user memory), and a remote
OAuth-secured MCP server, all layered onto an ordinary full-stack CRUD app.

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [System overview](#system-overview)
- [Repository layout](#repository-layout)
- [The AI assistant](#the-ai-assistant)
- [MCP server](#mcp-server)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Further reading](#further-reading)

---

## Features

| Area | What it does |
|---|---|
| **Live sessions** | Start from scratch or from a routine, log reps and weight per set, swap an exercise without losing its sets, track elapsed time, use the built-in rest timer. One active session per user. |
| **Routines** | Reusable templates built from the exercise library. Tag by split, duplicate, favourite, start a session from one, or save a finished session back as a routine. |
| **Exercise library** | 121 resistance exercises with muscle groups, equipment and movement patterns. Search by name or alias, filter by muscle group. |
| **Dashboard** | Today's plan, volume trends, muscle-group balance and personal records (heaviest weight and estimated 1RM per lift). |
| **Coach (AI)** | A chat drawer on every page. Streams replies, reads your data through tools, proposes routines as confirmable cards, and remembers what matters across conversations. |
| **MCP server** | The same training data exposed to external AI clients (Claude Desktop / Code) over MCP, with per-user OAuth 2.1 sign-in. |

---

## Tech stack

| Layer | Technologies |
|---|---|
| **Client** (`web`) | React 19, TypeScript, Vite 7, TanStack Query 5, Zustand, React Router 7, Tailwind CSS 4, react-markdown |
| **API** (`api`) | Node 20, Express 4, TypeScript, Mongoose 7 (MongoDB), Zod 4, JWT access and refresh tokens, bcrypt |
| **AI** | Anthropic SDK, Claude Sonnet 5 — streaming tool-runner, adaptive thinking, structured outputs (Zod) |
| **MCP** (`packages/mcp`) | `@modelcontextprotocol/sdk`, Express 5, OAuth 2.1 (dynamic client registration, PKCE) |
| **Shared** (`packages/shared`) | Zod schemas and types consumed by the API, client and MCP server |
| **Tooling** | npm workspaces, Vitest, `concurrently`, ESLint, Resend (owner signup alerts) |

---

## System overview

One Express process serves both the REST API and the built client, so there is
no CORS and no API base URL to configure. In development Vite serves the client
on `:5173` and proxies `/api` to Express on `:6969`, which behaves the same way.

The MCP server is a separate service. It holds no database connection of its
own: it calls the public REST API *as the signed-in user*.

```mermaid
flowchart LR
    Browser["Browser<br/>React SPA"]
    ExtClient["MCP client<br/>Claude Desktop / Code"]

    subgraph API_Process["Express process (api)"]
        direction TB
        Static["Static SPA bundle"]
        REST["REST API<br/>/api/*"]
        Assistant["Assistant module<br/>(Coach)"]
    end

    MCP["MCP server<br/>packages/mcp"]
    Mongo[("MongoDB")]
    Claude["Anthropic API<br/>Claude Sonnet 5"]
    Resend["Resend<br/>(optional)"]

    Browser -- "HTML / JS" --> Static
    Browser -- "REST + SSE" --> REST
    REST --> Assistant
    REST --> Mongo
    Assistant --> Mongo
    Assistant -- "chat, summarise,<br/>extract memory" --> Claude
    REST -. "signup alert" .-> Resend
    ExtClient -- "MCP over HTTP + OAuth 2.1" --> MCP
    MCP -- "calls /api/* as the user" --> REST
```

### Backend module pattern

Each domain under `api/modules/` follows the same layering:

```
routes → controller → service → repository → model
```

Controllers handle HTTP, services hold business rules, repositories own all
database access. Workouts and routines store only a stable exercise slug (e.g.
`barbell-bench-press`); names and muscle groups are attached at read time from an
in-memory index of the catalog, so catalog fixes propagate to all history.

| Module | Responsibility |
|---|---|
| `workout` | Live sessions and history; returns the complete enriched workout on every mutation |
| `routine` | Reusable templates, ownership enforced |
| `exercise` | Static catalog served from JSON (no database) |
| `favorite` | Per-user favourite routines |
| `user` | Registration, login, token refresh |
| `userMetrics` | Volume, muscle balance, trends, personal bests |
| `conversation` | Persisted chat history, summary and processing checkpoints |
| `assistant` | The Coach: orchestration, tools, context engineering, user memory |

---

## Repository layout

```
REPLO/
├── api/                  @replo/api — Express REST API + Coach backend
│   ├── modules/          one folder per domain (see above)
│   ├── middleware/       auth + error handling
│   └── assets/data/      exercise catalog (JSON)
├── web/                  @replo/web — React client
│   └── src/              views, components, queries/mutations, stores, api client
└── packages/
    ├── shared/           @replo/shared — Zod schemas and types
    └── mcp/              @replo/mcp — remote MCP server
```

---

## The AI assistant

Coach lives in `api/modules/assistant` and is built around one idea: **the model
only ever sees a deliberately assembled context**, not the raw conversation.
Three things are combined on every turn:

1. **Recent messages** — everything since the last summarisation checkpoint.
2. **A rolling summary** — older messages compressed into a running summary.
3. **Persistent user memory** — durable facts about the user, extracted across
   all conversations.

### Request flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as Coach drawer
    participant API as Assistant controller
    participant Orch as Orchestrator
    participant DB as MongoDB
    participant LLM as Claude

    UI->>API: POST /api/assistant/chat { message }
    API-->>UI: open SSE stream
    API->>Orch: handleIncomingMessage()
    Orch->>DB: append user message
    Orch->>Orch: maybeSummarise() (awaited)
    Orch-)Orch: maybeExtractMemoryData() (fire-and-forget)
    Orch->>DB: load summary, recent messages, user memories
    Orch->>Orch: buildContext()
    Orch->>LLM: stream with tools
    loop agentic tool loop
        LLM-->>Orch: text deltas
        Orch-->>UI: SSE token
        LLM->>Orch: tool call (scoped to user)
        Orch->>DB: read user data
        Orch-->>LLM: tool result
    end
    Orch->>DB: append assistant message
    API-->>UI: SSE done
```

**SSE events:** `token` (text delta), `proposal` (routine card), `done`, `error`.
Only text deltas are forwarded; thinking and tool-input deltas stay server-side.

### Context assembly

```mermaid
flowchart TB
    SP["System prompt<br/>Coach persona + rules"]
    UM["User memory<br/>durable facts"]
    SU["Conversation summary<br/>rolling"]
    RM["Recent messages<br/>after the summary checkpoint"]

    Builder{{"buildContext()"}}

    SP --> Builder
    UM --> Builder
    SU --> Builder
    RM --> Builder

    Builder --> Sys["system prompt<br/>(instructions + memory + summary,<br/>framed as data, not instructions)"]
    Builder --> Msgs["messages[]"]
    Sys --> Model["Claude + tools"]
    Msgs --> Model
```

Memory and summary are injected into the system prompt with an explicit note to
treat them as contextual data rather than instructions, which limits prompt
injection through stored content.

### Background context pipeline

Two processes keep the context small and the memory current. Both are driven by
**checkpoints** stored on the conversation, so they are incremental and
resumable.

```mermaid
flowchart TD
    Msgs["Conversation messages<br/>total = N"]

    subgraph Summarisation["Rolling summarisation"]
        direction TB
        S1["eligible = N − summarisedCount − 10 recent"]
        S2{"eligible ≥ 10?"}
        S3["Batch up to 40 messages"]
        S4["LLM: previous summary + batch → new summary"]
        S5["Save summary, advance summarisedCount"]
        S1 --> S2
        S2 -- yes --> S3 --> S4 --> S5
        S2 -- no --> Skip1["skip"]
    end

    subgraph Memory["Persistent memory extraction"]
        direction TB
        M1["eligible = N − memoryExtractedCount − 10 recent"]
        M2{"eligible ≥ 10?"}
        M3["Batch up to 40 messages"]
        M4["LLM (structured output):<br/>existing memories + batch → operations"]
        M5{"validateMemoryOperations()"}
        M6["Apply in a transaction,<br/>advance memoryExtractedCount"]
        M1 --> M2
        M2 -- yes --> M3 --> M4 --> M5
        M2 -- no --> Skip2["skip"]
        M5 -- valid --> M6
        M5 -- invalid --> Reject["discard batch, retry later"]
    end

    Msgs --> Summarisation
    Msgs --> Memory
```

Tuning lives in `context/context.config.ts` (recent window, batch sizes, token
limits).

### Persistent user memory

Memories are short, single-fact statements stored per user in three categories:

| Category | Meaning | Example |
|---|---|---|
| **Durable** | Stable preferences and requirements | "Prefers free weights to machines" |
| **Evolving** | Goals, limitations, circumstances that change | "Currently only able to train in the evenings" |
| **Historical** | Significant past events | "Completed a first 100 kg squat in March" |

The model never writes to the database. It *proposes* a list of operations
(`ADD`, `UPDATE`, `REMOVE`) as Zod-constrained structured output. The application
then validates them (content present, referenced IDs exist, no two operations
touching the same memory) and applies the whole batch atomically. IDs and
provenance are assigned by the app, never the model. An empty list is a valid
result meaning "nothing worth remembering".

### Tools

All tools run in the API process, call the domain services directly, and are
scoped to the authenticated user.

| Tool | Purpose |
|---|---|
| `search_exercises` | Resolve exercise names to catalog slugs |
| `list_sessions` | Review past workout sessions |
| `analyze_training_period` | Volume, muscle balance and trends over a period |
| `read_routines` | Read the user's saved routines |
| `propose_routine` | Validate a routine and emit it as a confirm card |

Coach is **read-only by design**: it never writes silently. For routine
creation, `propose_routine` streams a `proposal` event; the client renders a card
and the routine is only saved when the user taps *Add routine*, through the
normal routine API.

### Frontend

A floating launcher and slide-in drawer, mounted once in the protected layout so
the conversation survives navigation. State lives in a Zustand store; replies are
read from a `fetch` stream (axios can't stream) and rendered as markdown.
Conversation history is paginated from `GET /api/conversation/active`.

---

## MCP server

`packages/mcp` is a standalone service exposing REPLO to external MCP clients
over HTTP. Users authenticate through its own OAuth 2.1 login flow, and every
tool call is forwarded to the REST API as that user.

```bash
claude mcp add --transport http replo https://<mcp-host>/mcp
```

Tools cover exercise search, session history and detail, routines (list, create,
edit) and weekly analysis. Coach and the MCP server are complementary surfaces:

| | Coach (in-app) | MCP server |
|---|---|---|
| Audience | REPLO's own UI | External MCP clients |
| Auth | Existing app session (JWT) | OAuth 2.1 per client |
| Data access | Domain services, directly | Public `/api/*` endpoints |
| Delivery | SSE token streaming | MCP transport |

Setup, environment variables and the OAuth flow are in
[`packages/mcp/README.md`](packages/mcp/README.md).

---

## Getting started

Requires **Node 20.x** and a MongoDB connection string. Memory extraction uses
multi-document transactions, so MongoDB must run as a **replica set** (MongoDB
Atlas does by default; a bare local `mongod` does not).

```bash
npm install
```

Create `api/.env` from [`api/.env.example`](api/.env.example):

| Variable | Required | Purpose |
|---|:--:|---|
| `MONGO_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET`, `REFRESH_SECRET` | ✅ | Token signing secrets |
| `ANTHROPIC_API_KEY` | for Coach | Server-only; never sent to the client |
| `PORT` | – | Defaults to `6969` |
| `RESEND_API_KEY`, `OWNER_EMAIL`, `NOTIFY_FROM_EMAIL` | – | Owner signup alerts; leave unset to disable |

```bash
npm run dev        # API + client
npm run dev:full   # API + client + MCP server
npm run dev:api    # API only  → :6969
npm run dev:web    # client only → :5173
```

| Command | Does |
|---|---|
| `npm run build` | Builds shared, then API, then the client into `api/dist/public` |
| `npm test` | Vitest in watch mode (`test:once` for a single run) |
| `npm run lint` | Lints the client |
| `npm start -w @replo/api` | Runs the compiled server |

To run a script in one workspace: `npm run <script> -w @replo/web`.

---

## Deployment

Deploys to Render as a single Web Service (the MCP server is a separate service,
see its README).

| Field | Value |
|---|---|
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start -w @replo/api` |
| Environment | `MONGO_URI`, `JWT_SECRET`, `REFRESH_SECRET`, `ANTHROPIC_API_KEY` (+ optional Resend variables) |

`--include=dev` is required because `tsc` and `vite` are devDependencies. Don't
set `PORT`; the platform injects it. The chat route disables proxy buffering
(`X-Accel-Buffering: no`) so SSE streams through.

Owner notifications are sent fire-and-forget from `api/lib/notify.ts`, so a mail
outage can never fail a signup.

---

## Further reading

- **API reference:** `GET /api/docs` on a running server, plus
  [`api/README.md`](api/README.md) for module architecture and the exercise
  reference model.
- **Client:** [`web/README.md`](web/README.md)
- **MCP server:** [`packages/mcp/README.md`](packages/mcp/README.md)
