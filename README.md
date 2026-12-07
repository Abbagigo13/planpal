# PlanPal

PlanPal is a human-backed AI concierge for plans worth leaving the house for. A user shares a place, time, budget, and mood; PlanPal turns that small idea into a practical itinerary with activities, timing, estimated costs, reasons, and easy refinement actions.

## What we are building

The first product is a budget-aware Saturday date-night planner. It is designed for people who want a memorable evening but do not want to spend an hour comparing maps, event pages, menus, and social posts. The experience starts with a warm three-step planner and ends with a timeline that feels ready to use.

Underneath the friendly interface is an accountable agent workflow. PlanPal checks whether a fresh human-backed agent is eligible for premium recommendations, pays only for the information it needs, and shows the user a compact trust and payment receipt. The technical details are available without making crypto knowledge a requirement.

## Why we are building it

Recommendation systems often optimize for more links rather than a better decision. PlanPal is built around the opposite outcome: help a person decide, leave the house, and have a good experience. The project also explores how autonomous agents can become more trustworthy when human-backed identity and per-request payment are treated as product behavior rather than hidden infrastructure.

## Who PlanPal is for

PlanPal serves everyday people planning date nights, weekend adventures, birthdays, and food crawls. It also serves agent operators who need to demonstrate a useful real-world job, premium information providers that want accountable agent traffic, and builders evaluating human-backed agent payments.

## Live demo and how to reach it

| What | Where |
|---|---|
| Web app | https://planpal-self.vercel.app (planner at `/app`) |
| Health check | https://planpal-self.vercel.app/api/health returns `{"status":"ok"}` |
| Agent status (typed tRPC) | https://planpal-self.vercel.app/api/trpc/agent.status?input=%7B%22json%22%3Anull%7D |
| ERC-8004 agent metadata | https://planpal-self.vercel.app/agent.json |
| Demo video | https://youtu.be/SBe7Ws0N2uA |
| Announcement on X | https://x.com/abbagigo/status/2129614645958721848 |

Agents and reviewers can call the tRPC API under `/api/trpc`. See [`docs/API.md`](./docs/API.md) for procedures, inputs, and outputs.

## Current product status

The landing page, responsive planner, documentation surface, backend procedures, agent policy, and refinement flow are implemented and deployed on Vercel. The planner UI calls typed tRPC procedures. When a MySQL `DATABASE_URL` is configured, plans, itinerary items, agent status snapshots, and payment receipts are persisted. The public demo deployment runs without a database, so plans are kept in server memory for the session.

**Real places.** Premium plans use real places from OpenStreetMap (Overpass, with a Nominatim search fallback): a walk, a dinner, and an encore near the requested location, each with a link to its OpenStreetMap page. OpenStreetMap has no prices or availability, so costs are shown as estimates from the user's budget and availability is marked as unconfirmed. Travel times are rough straight-line estimates. If live place data cannot be fetched, PlanPal does not charge and returns a clearly labelled limited plan instead of inventing venues. Place data is © OpenStreetMap contributors.

**Identity.** PlanPal's agent key is verified on Celo mainnet as Self Agent ID `215`. The deployed demo runs in `self` mode and reads that registration live from the Self registry.

**Payments.** x402 constructs and verifies a Celo USDC payment and settles through Celo's hosted facilitator. The facilitator rejects payments where payer and recipient are the same address, so PlanPal pays from a separate low-balance buyer wallet to its agent wallet. Live settlement is switched off by default in the deployed demo (`ENABLE_LIVE_CELO_TX=false`), so plan creation there returns a receipt marked `provider: "demo"` and `liveTransaction: false`; this keeps visitors from spending the buyer wallet. Real settlements were run and are linked in the evidence table below. `x402Support` stays `false` in `agent.json` because PlanPal does not expose a public HTTP 402 endpoint for other agents to call.

## On-chain evidence (Celo mainnet, chain ID 42220)

| Item | Value |
|---|---|
| Self Agent ID | `215` |
| ERC-8004 agent ID | `10138` |
| ERC-8004 registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| Registration transaction (carries attribution tag `celo_e667c914009d`) | [`0x888f68ef...d13f`](https://celoscan.io/tx/0x888f68efc5e32db812d0254fd3326403473d8af544fb31a0c59c5bbfa624d13f), block 83784731 |
| Live x402 settlement 1 (USDC, $0.02) | [`0xf06b1523...a725`](https://celoscan.io/tx/0xf06b1523dbbb0dfc7d7f90351ef51e9bc5cf04c7bb98ef5060454426abbaa725) |
| Live x402 settlement 2 (USDC, $0.02) | [`0x14ef3b95...0a9c`](https://celoscan.io/tx/0x14ef3b95b332ff2738ad9675cd9ac22a4f060c042ecc2ea48273052536880a9c) |
| Live x402 settlement 3 (USDC, $0.02) | [`0xc2fefc4e...c8d0`](https://celoscan.io/tx/0xc2fefc4e3ed92831ce859c1aec72ece00792da464e54b61a82dff765db1ac8d0) |
| Agent wallet and x402 PayTo | `0x6170873349c100A2C23f9C51383a6aA7b16Aa17C` |
| x402 buyer wallet | `0x649B1c07E907bD73cF0BFe62862f2CF23Be2Aa3d` |

## Hackathon direction

PlanPal targets the **Self Agent ID: Verified Agent Payments** track of Agents Open for Business on Celo, and satisfies the ERC-8004 requirement with agent ID `10138`. Direct PlanPal transactions use the registered attribution tag:

```text
celo_e667c914009d
```

The agent wallet registered the ERC-8004 identity and holds CELO for gas. Hosted x402 settlement is submitted and gas-funded by the facilitator, so PlanPal cannot append its own on-chain attribution suffix to that separate transaction. x402 payments are credited to the PayTo address above.

The Celo target is mainnet, chain ID `42220`. Live transaction execution is disabled by default with:

```text
ENABLE_LIVE_CELO_TX=false
```

## Project documentation

The complete documentation index is in [`docs/README.md`](./docs/README.md).

| Document | Purpose |
|---|---|
| [PRD](./docs/PRD.md) | Product problem, users, goals, requirements, and acceptance criteria |
| [DESIGN](./docs/DESIGN.md) | Visual identity, layout, interaction, states, and mobile behavior |
| [ARCHITECTURE](./docs/ARCHITECTURE.md) | Frontend, server, policy, payment, and persistence boundaries |
| [DATABASE](./docs/DATABASE.md) | Tables, privacy rules, money representation, and migrations |
| [API](./docs/API.md) | Typed tRPC procedures, inputs, outputs, and errors |
| [AGENTS](./docs/AGENTS.md) | Agent policy, human-backed identity, payment, and privacy contract |
| [Project Implementation](./docs/PROJECT_IMPLEMENTATION.md) | Current stack, delivered slices, and next implementation phases |
| [Setup](./docs/SETUP.md) | Installation, environment, demo modes, migrations, and checks |
| [Feature Development](./docs/FEATURE_DEVELOPMENT.md) | How to add missions, providers, server behavior, and UI features |
| [Authentication & Security](./docs/AUTHENTICATION_SECURITY.md) | Sessions, secrets, identity validation, payment safety, and data minimization |
| [MCP Connection](./docs/MCP_CONNECTION.md) | Secure external-provider boundary and connection pattern |
| [Integrations](./docs/INTEGRATIONS.md) | Self Agent ID, x402, Celo, ERC-8004, and recommendation providers |
| [ERC-8004 registration draft](./docs/ERC8004_REGISTRATION.DRAFT.json) | Original metadata draft; the published version is served at `/agent.json` and registered as agent ID `10138` |
| [Testing](./docs/TESTING.md) | Automated checks, database verification, manual QA, and launch validation |

The original implementation and design plan remains in [`plan.md`](./plan.md), and the active delivery checklist is in [`TODO.md`](./TODO.md).

## Local development

```bash
pnpm install
pnpm dev
```

Run the standard validation suite:

```bash
pnpm check
pnpm test
pnpm build
```

For demo policy states:

```bash
PLANPAL_DEMO_AGENT_STATUS=verified pnpm dev
PLANPAL_DEMO_AGENT_STATUS=stale pnpm dev
```

## Testing and security

- 41 automated tests cover place lookup and its fallbacks, the planner, and the safety rules: Self Agent ID stale, missing, and unverified proofs, signed-request rejection, x402 spending cap, buyer equal to PayTo, rejected verification, rejected settlement, and uncertain settlement with no automatic retry.
- The full dependency audit (`pnpm audit`) reported no known vulnerabilities on 6 December 2026, using pinned patched versions through `pnpm-workspace.yaml` overrides.
- The full git history was scanned for committed secrets before submission; only the `.env.example` template is tracked.
- Secrets live only in Sensitive, Production-only Vercel environment variables.

## Safety and privacy

Never commit `.env`, wallet private keys, seed phrases, or provider credentials. Do not store passports or personal identity documents. Keep credentials server-side and use secure project configuration. Use dedicated low-balance wallets for demonstrations. When live x402 is switched on, anyone using the site can trigger payments, so the buyer wallet's USDC balance is the real spending limit; keep it small and switch live mode off again when finished.

## Recent checkpoints

- `e75961a` — wired guarded Self Agent ID and Celo x402 adapters; live settlement remains disabled.
- `c13c9bd` — recorded the reviewed database migration and persistence verification.
- `64ea149` — connected the planner UI to backend procedures.
- `52258ab` — added the guarded backend foundation.