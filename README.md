# 🛡️ FlagSentry
### Autonomous Canary Rollout & Guardrail Engine for Flagsmith
**Toggle Wars Hackathon &middot; Track 03: Build on Open-Source Flagsmith**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15.1-black?logo=next.js)](https://nextjs.org/)
[![Flagsmith](https://img.shields.io/badge/Flagsmith-Open--Source%20%26%20Cloud-red?logo=flagsmith)](https://flagsmith.com/)
[![Express](https://img.shields.io/badge/Express-4.21-lightgrey?logo=express)](https://expressjs.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

---

## 💡 Concept: Turning Flagsmith's Static Dial into an Automated Thermostat

In modern feature management, a **multivariate feature flag** (e.g. `checkout_engine_v2`) splits incoming user traffic between `"control"` (stable baseline code) and `"canary"` (new risky code) by percentage (e.g., 95% control / 5% canary).

However, Flagsmith is traditionally a **static dial**—an on-call engineer must manually adjust percentages, stare at Grafana or Datadog dashboards, and panic-revert the flag if error rates spike.

**FlagSentry transforms Flagsmith from a static dial into an automated, self-healing thermostat:**
1. **Automated Soak Progression:** Advances canary allocation through configurable stages (`5% ➔ 20% ➔ 50% ➔ 100%`) as each step's soak duration passes safely.
2. **Isolated Sliding-Window Telemetry:** Tracks 5xx error rates and p95 latency independently for `control` and `canary` across a rolling 15-second window.
3. **Autonomous Tripwire Guardrails:** If canary error rate exceeds threshold (`> 5%`) or latency spikes (`> 600ms`), FlagSentry **immediately aborts the rollout and resets canary weight to 0%** in Flagsmith via the Admin API within milliseconds.
4. **Real-Time Control Plane:** Next.js dashboard connected via Server-Sent Events (SSE) providing live traffic gauges, audit trails, chaos injection, and a manual emergency kill-switch.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Clients["Traffic Simulator / Users"]
        U["Deterministic User Pool (user_1 .. user_200)"]
    end

    subgraph TargetApp["Target App :3001 (Node.js/Express)"]
        FS["@flagsmith/nodejs SDK\n(Local Evaluation Mode - 3s Poll)"]
        CH["Chaos Fault Injector\n(POST /chaos, Isolated to Canary)"]
        API["GET /api/checkout?userId=..."]
    end

    subgraph Flagsmith["Flagsmith Feature Management"]
        CLOUD["Flagsmith Cloud / Self-Hosted Docker\n(Multivariate Flag: checkout_engine_v2)"]
    end

    subgraph Controller["FlagSentry Controller :4000"]
        AGG["Telemetry Aggregator\n(15s Rolling Window per Variant)"]
        SM["Canary State Machine\n(IDLE ➔ RUNNING ➔ PROMOTED | ROLLED_BACK)"]
        ADMIN["FlagsmithAdminClient\n(v2 Feature Versioning Lifecycle: Draft ➔ Patch ➔ Publish)"]
    end

    subgraph Dashboard["Next.js Control Plane :3000"]
        UI["Real-Time Operator UI\n(Live SSE Stream, Traffic Split Bar, Kill-Switch)"]
    end

    U -->|HTTP Requests| API
    FS <-->|Background Sync| CLOUD
    API -->|Evaluate Variant| FS
    API -->|Apply Chaos if Canary| CH
    API -.->|Async Telemetry Receipt| AGG
    AGG -->|Compute Metrics| SM
    SM -->|Mutate Weights on Soak / Breach| ADMIN
    ADMIN -->|PATCH /publish/ (Weight: 0%-100%)| CLOUD
    SM -->|Stream Updates (SSE)| UI
    UI -->|Start Rollout / Chaos / Kill-Switch| Controller
    UI -->|Trigger Chaos| CH
```

---

## 🚀 Key Technical Innovations

### 1. Flagsmith Local Evaluation (`@flagsmith/nodejs`)
The target checkout service uses `@flagsmith/nodejs` in **Local Evaluation Mode** (`enableLocalEvaluation: true`, `environmentRefreshIntervalSeconds: 3`).
- **Zero-Latency Flag Resolution:** Identities are bucketed sub-millisecond in memory using Flagsmith's consistent hashing algorithm.
- **Resilient Fallback:** Protected by a safe `defaultFlagHandler` that returns `"control"` if Flagsmith is ever unreachable.
- **Fast Propagation:** Changes published in Flagsmith propagate locally within 3 seconds.

### 2. Flagsmith Cloud v2 Feature Versioning Support
Flagsmith Cloud environments enforce explicit version control. Direct `PATCH` calls to `/featurestates/{id}/` fail with HTTP 400.
FlagSentry's [`FlagsmithAdminClient`](file:///d:/flagsmith-toggle-hackathon/controller/src/flagsmithAdmin.ts) implements the complete **v2 feature versioning lifecycle**:
1. `POST /api/v1/environments/{envId}/features/{featureId}/versions/` creates a draft version UUID.
2. `GET /api/v1/environments/{envId}/features/{featureId}/versions/{uuid}/featurestates/` retrieves the new draft state.
3. `PATCH /api/v1/environments/{envId}/features/{featureId}/versions/{uuid}/featurestates/{fsId}/` updates `multivariate_feature_state_values`.
4. `POST /api/v1/environments/{envId}/features/{featureId}/versions/{uuid}/publish/` publishes the change atomically.

### 3. Dynamic Flag Auto-Discovery
Users only supply their human feature name (e.g. `checkout_engine_v2`). The client automatically discovers:
- `featureId`
- `featureStateId`
- `variationStateId`
- `optionId` (for the `"canary"` variant)

### 4. Mathematical Chaos Cohort Isolation
The target application includes an artificial chaos engine (`POST /chaos`, `POST /chaos/reset`). Chaos fault injection (HTTP 500s or latency) is mathematically isolated to `variant === "canary"`:
- **Canary Error Rate:** Injected up to 80%–100%.
- **Control Error Rate:** Stays strictly at 0.0%, proving that control traffic is unaffected while the guardrail fires.

---

## ⚡ Quickstart

### Prerequisites
- Node.js 18+ (tested on Node 22)
- npm 9+

### 1. Installation
Clone the repository and install all monorepo workspaces:
```bash
git clone https://github.com/your-username/flagsmith-toggle-hackathon.git
cd flagsmith-toggle-hackathon
npm install
```

### 2. Environment Configuration
Copy the sample environment file:
```bash
cp .env.example .env
```

#### Option A: Flagsmith Cloud (Recommended for Hackathon Evaluation)
Fill in your credentials in `.env`:
```env
FLAGSMITH_ADMIN_URL=https://api.flagsmith.com/api/v1
FLAGSMITH_EDGE_URL=https://edge.api.flagsmith.com/api/v1/
FLAGSMITH_SERVER_KEY=ser.your_server_key_here
FLAGSMITH_ENV_KEY=your_client_env_key_here
FLAGSMITH_ADMIN_TOKEN=your_admin_token_here
FLAGSMITH_FEATURE_NAME=checkout_engine_v2
```

#### Option B: Self-Hosted Docker Flagsmith
Start the self-hosted Flagsmith stack:
```bash
docker compose up -d
```
Flagsmith UI will be available at `http://localhost:8000`. Update `.env`:
```env
FLAGSMITH_ADMIN_URL=http://localhost:8000/api/v1
FLAGSMITH_EDGE_URL=http://localhost:8000/api/v1/
```

---

## 🎮 Running Live Demos

FlagSentry is built for 1-command reproducibility.

### Demo 1: Healthy Progressive Rollout (Auto-Promotion)
Runs continuous traffic (18 req/s across 200 users), walks through `5% ➔ 20% ➔ 50% ➔ 100%`, and confirms 100% promotion in Flagsmith:
```bash
npm run demo:healthy
```
Terminal output:
```text
 FlagSentry Live Traffic Simulator | T+24.1s | Rate: 17 req/s
 Engine State:    ✔ PROMOTED (100% Canary Active)
 Flagsmith Split: 0% Control / 100% Canary Allocation
 Observed Split:  Control: [█████████░░░░░░] 57% | Canary: [██████░░░░░░░░░] 43%
 ------------------------------------------------------------------------------
 Control Variant: 137 reqs | Errors: 0 (0.0%) | P95: 47ms
 Canary Variant:  104 reqs | Errors: 0 (0.0%) | P95: 47ms
 Total Requests:  386 (200 OK: 386, 500 ERR: 0)
--------------------------------------------------------------------------------

[Simulator] Terminal state "PROMOTED" reached. Finalizing...
[Simulator] Querying live Flagsmith Admin API to verify live state...
   - Flagsmith Feature:        checkout_engine_v2 (ID: 306087)
   - Live Canary Percentage:   100%
   ✅ Live Flagsmith Verification PASSED: Canary weight successfully confirmed at 100% in Flagsmith Cloud!
```

---

### Demo 2: Chaos Injection & Autonomous Guardrail Rollback
Starts a rollout, injects 80% error rate into Canary at T+10s, trips the >5% error guardrail at T+14s, and proves Flagsmith Cloud is kill-switched to 0%:
```bash
npm run demo:chaos
```
Terminal output:
```text
🔥 [CHAOS TRIGGERED] Injecting 80% error rate into Canary via POST /chaos...
[Chaos] Updated configuration: failureRate=0.8, extraLatencyMs=0ms

--------------------------------------------------------------------------------
 FlagSentry Live Traffic Simulator | T+14.0s | Rate: 16 req/s
 Engine State:    ✖ ROLLED_BACK (Canary Kill-Switched to 0%)
 Flagsmith Split: 100% Control / 0% Canary Allocation
 Observed Split:  Control: [██████████░░░░░] 66% | Canary: [█████░░░░░░░░░░] 34%
 ------------------------------------------------------------------------------
 Control Variant: 147 reqs | Errors: 0 (0.0%) | P95: 47ms
 Canary Variant:  77 reqs | Errors: 5 (6.5%) | P95: 47ms
 ⚠️  [CHAOS ACTIVE] Injected 80% 500 error rate into Canary (4.0s ago)
 🚨 [ROLLBACK REASON] Canary error rate 5.4% (4/74 5xx) breached maximum threshold of 5.0%
 Total Requests:  224 (200 OK: 219, 500 ERR: 5)
--------------------------------------------------------------------------------

[Simulator] Terminal state "ROLLED_BACK" reached. Finalizing...
[Simulator] Querying live Flagsmith Admin API to verify live state...
   - Flagsmith Feature:        checkout_engine_v2 (ID: 306087)
   - Live Canary Percentage:   0%
   ✅ Live Flagsmith Verification PASSED: Canary weight successfully confirmed at 0% in Flagsmith Cloud!
```

---

### Demo 3: Interactive Web Dashboard & Real-Time Control Plane
Start all services (Controller on :4000, Target App on :3001, Dashboard on :3000):
```bash
npm run dev:all
```
Open **`http://localhost:3000`** in your browser.

In another terminal, start continuous user traffic:
```bash
npm run simulate
```

From the dashboard, you can:
1. **Launch Rollouts:** Choose between "⚡ Fast Demo" or "🏢 Production" soak schedules.
2. **Watch Live Telemetry:** Observe the real-time split bar and side-by-side error/latency cards update via SSE.
3. **Trigger Chaos:** Click "Trigger Chaos (40% 5xx Errors)" to watch the guardrails trip and auto-rollback to 0%.
4. **Emergency Kill-Switch:** Press the prominent red button to instantly lock the flag at 0% in Flagsmith.
5. **Inspect Audit History:** Expand any historical event to view the exact Flagsmith version UUID and telemetry snapshot.

---

## 📁 Repository Structure

```text
flagsmith-toggle-hackathon/
├── controller/                  # FlagSentry Brain & Control Plane Engine (:4000)
│   ├── src/
│   │   ├── flagsmithAdmin.ts    # Flagsmith Admin API Client (v1/v2 versioning, auto-discovery)
│   │   ├── telemetry.ts         # 15s Sliding Window isolated metrics (control vs canary)
│   │   ├── canaryEngine.ts      # Rollout state machine (IDLE/RUNNING/PROMOTED/ROLLED_BACK)
│   │   └── server.ts            # REST & Server-Sent Events (SSE) server
│   └── src/__tests__/           # Vitest unit & integration test suite (9 passing tests)
│
├── target-app/                  # Demo E-Commerce Checkout Service (:3001)
│   └── src/
│       ├── flagsmith.ts         # @flagsmith/nodejs in Local Evaluation mode
│       ├── chaos.ts             # Fault-injection isolated strictly to canary requests
│       ├── telemetryClient.ts   # Non-blocking telemetry emitter to controller
│       └── server.ts            # Express endpoints (/api/checkout, /chaos, /health)
│
├── dashboard/                   # Real-Time Control Plane UI (:3000)
│   └── src/
│       ├── app/page.tsx         # SSE live streaming client page
│       ├── components/          # Status banner, Traffic dial, Health cards, Controls, Audit log
│       └── types/               # Shared TypeScript schemas
│
├── scripts/                     # Test & Simulation Suite
│   ├── simulate.ts              # 18 req/s traffic generator across 200 users with live ANSI UI
│   ├── test-flagsmith-api.ts    # Phase 1 Admin API live test
│   ├── test-phase3-integration.ts # Phase 3 Local Evaluation test
│   └── test-phase5-dashboard.ts # Phase 5 SSE & Control Plane integration test
│
├── docker-compose.yml           # Complete self-hosted Flagsmith + Postgres setup
├── .env.example                 # Documented environment template
└── package.json                 # Monorepo configuration & convenience scripts
```

---

## 📡 API Reference

### Controller Endpoints (Port 4000)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/telemetry` | `POST` | Ingests receipt `{ variant, statusCode, latencyMs }` from target app |
| `/rollout/start` | `POST` | Starts canary rollout with configured soak steps and guardrails |
| `/rollout/rollback` | `POST` | Manual operator emergency kill-switch (forces 0% in Flagsmith) |
| `/status` | `GET` | Returns full state snapshot, metrics, and audit log history |
| `/events` | `GET` | Server-Sent Events (SSE) stream emitting real-time updates every 1s & on state transitions |
| `/health` | `GET` | Service health status |

### Target App Endpoints (Port 3001)
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/checkout?userId=...` | `GET` | Evaluates flag locally, applies chaos if canary, returns `X-Flag-Variant` |
| `/chaos` | `GET / POST`| Inspect or configure chaos failure rate (`0.0`–`1.0`) and latency |
| `/chaos/reset` | `POST` | Resets chaos failure rate to 0.0 |
| `/health` | `GET` | Service status and local evaluation health |

---

## 🧪 Verification & Testing Commands

To run all automated verification checks:

```bash
# 1. Run unit test suite
npm run test:all

# 2. Typecheck all workspaces (controller, target-app, dashboard, scripts)
npm run typecheck:all

# 3. Test Flagsmith Admin API mutation & versioning
npm run test:flagsmith

# 4. Test Target App local evaluation & chaos isolation
npm run test:phase3

# 5. Test Live Dashboard SSE Stream & Control Actions
npm run test:phase5

# 6. Build Next.js Dashboard production bundle
npm run build:all
```

---

## 🛡️ License
Distributed under the MIT License. Built for the Toggle Wars Hackathon (Track 03: Build on Open-Source Flagsmith).
