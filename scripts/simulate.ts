/**
 * FlagSentry Traffic & Chaos Simulator CLI
 *
 * Generates continuous realistic user traffic against target-app (15-20 req/s)
 * using a deterministic pool of 200 user IDs to demonstrate Flagsmith's
 * consistent hashing algorithm.
 *
 * Supports:
 * - Clean live terminal dashboard showing traffic split, error rates, and state
 * - Automatic or manual rollout progression
 * - Dynamic chaos injection (--chaos-after <seconds> --chaos-rate <0.0-1.0>)
 * - Automated headless verification mode (--exit-on-finish)
 * - Self-hosting check (auto-starts controller & target-app if not already up)
 */

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { FlagsmithAdminClient } from '../controller/src/flagsmithAdmin.js';
import { app as controllerApp, engine } from '../controller/src/server.js';
import { app as targetApp } from '../target-app/src/server.js';
import { resetChaos, setChaosConfig } from '../target-app/src/chaos.js';

// Load environment variables
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), 'track-3/.env'),
];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

// Parse CLI flags
const args = process.argv.slice(2);
function getArg(flag: string, fallback: string = ''): string {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}
function hasFlag(flag: string): boolean {
  return args.includes(flag);
}

const reqRate = Math.max(1, parseInt(getArg('--rate', '18'), 10));
const chaosAfterSec = getArg('--chaos-after') ? parseFloat(getArg('--chaos-after')) : null;
const chaosRate = parseFloat(getArg('--chaos-rate', '0.6'));
const chaosLatency = parseInt(getArg('--chaos-latency', '0'), 10);
const isFastMode = hasFlag('--fast');
const autoRollout = hasFlag('--auto-rollout');
const exitOnFinish = hasFlag('--exit-on-finish');
const durationSec = getArg('--duration') ? parseFloat(getArg('--duration')) : null;

const CONTROLLER_PORT = parseInt(process.env.CONTROLLER_PORT || '4000', 10);
const TARGET_APP_PORT = parseInt(process.env.TARGET_APP_PORT || '3001', 10);
const CONTROLLER_URL = `http://localhost:${CONTROLLER_PORT}`;
const TARGET_APP_URL = `http://localhost:${TARGET_APP_PORT}`;

// Deterministic pool of 200 users
const USER_POOL_SIZE = 200;
const userPool: string[] = Array.from({ length: USER_POOL_SIZE }, (_, i) => `user_${i + 1}`);

// Live stats accumulator
const stats = {
  totalSent: 0,
  controlRequests: 0,
  canaryRequests: 0,
  status200: 0,
  status500: 0,
  otherStatus: 0,
  recentStatusCodes: [] as number[],
  startTime: Date.now(),
  lastSecSent: 0,
  currentRps: 0,
  chaosInjectedAt: null as number | null,
};

let controllerServer: http.Server | null = null;
let targetServer: http.Server | null = null;
let trafficInterval: NodeJS.Timeout | null = null;
let displayInterval: NodeJS.Timeout | null = null;
let isStopping = false;

// Flagsmith Admin client for direct verification
const adminUrl = process.env.FLAGSMITH_ADMIN_URL || process.env.FLAGSMITH_API_URL || 'http://localhost:8000/api/v1';
const adminToken = process.env.FLAGSMITH_ADMIN_TOKEN || '';
const envKey = process.env.FLAGSMITH_ENV_KEY || '';
const featureTarget = process.env.FLAGSMITH_FEATURE_ID || 'checkout_engine_v2';
const flagsmithAdmin = new FlagsmithAdminClient({ apiUrl: adminUrl, adminToken });

async function ensureServicesRunning(): Promise<void> {
  // Check/Start Controller
  try {
    const res = await fetch(`${CONTROLLER_URL}/health`);
    if (res.ok) {
      console.log(`[Simulator] Connected to Controller at ${CONTROLLER_URL}`);
    }
  } catch {
    controllerServer = controllerApp.listen(CONTROLLER_PORT);
    console.log(`[Simulator] Started Controller Server on port ${CONTROLLER_PORT}`);
  }

  // Check/Start Target App
  try {
    const res = await fetch(`${TARGET_APP_URL}/health`);
    if (res.ok) {
      console.log(`[Simulator] Connected to Target App at ${TARGET_APP_URL}`);
    }
  } catch {
    targetServer = targetApp.listen(TARGET_APP_PORT);
    console.log(`[Simulator] Started Target App on port ${TARGET_APP_PORT}`);
  }

  // Allow warm-up
  await new Promise((r) => setTimeout(r, 1500));
}

function renderBar(percent: number, totalWidth: number = 20): string {
  const filled = Math.min(totalWidth, Math.max(0, Math.round((percent / 100) * totalWidth)));
  const empty = totalWidth - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

async function renderDashboard(): Promise<void> {
  const elapsedSec = ((Date.now() - stats.startTime) / 1000).toFixed(1);
  let statusData: any = null;

  try {
    const res = await fetch(`${CONTROLLER_URL}/status`);
    if (res.ok) {
      statusData = await res.json();
    }
  } catch {
    // Ignore transient errors
  }

  const engineState = statusData?.state || 'UNKNOWN';
  const weight = statusData?.currentWeightPercent ?? 0;
  const currentStep = (statusData?.currentStepIndex ?? 0) + 1;
  const totalSteps = statusData?.steps?.length || 4;
  const soakRemaining = statusData?.stepSoakRemainingSeconds ?? 0;

  const tel = statusData?.telemetry || {
    control: { total: 0, errors: 0, errorRate: 0, p95LatencyMs: 0 },
    canary: { total: 0, errors: 0, errorRate: 0, p95LatencyMs: 0 },
  };

  const totalVariantReqs = (tel.control.total + tel.canary.total) || 1;
  const controlSplit = Math.round((tel.control.total / totalVariantReqs) * 100);
  const canarySplit = Math.round((tel.canary.total / totalVariantReqs) * 100);

  const stateBadge =
    engineState === 'RUNNING'
      ? `\x1b[33m● RUNNING\x1b[0m (Step ${currentStep}/${totalSteps} | Soak: ${soakRemaining}s remaining)`
      : engineState === 'PROMOTED'
      ? `\x1b[32m✔ PROMOTED (100% Canary Active)\x1b[0m`
      : engineState === 'ROLLED_BACK'
      ? `\x1b[31m✖ ROLLED_BACK (Canary Kill-Switched to 0%)\x1b[0m`
      : `\x1b[36m○ IDLE\x1b[0m`;

  console.log('\n--------------------------------------------------------------------------------');
  console.log(` FlagSentry Live Traffic Simulator | T+${elapsedSec}s | Rate: ${stats.currentRps} req/s`);
  console.log(` Engine State:    ${stateBadge}`);
  console.log(` Flagsmith Split: ${100 - weight}% Control / ${weight}% Canary Allocation`);
  console.log(` Observed Split:  Control: [${renderBar(controlSplit, 15)}] ${controlSplit}% | Canary: [${renderBar(canarySplit, 15)}] ${canarySplit}%`);
  console.log(` ------------------------------------------------------------------------------`);
  console.log(
    ` Control Variant: ${tel.control.total} reqs | Errors: ${tel.control.errors} (${(tel.control.errorRate * 100).toFixed(1)}%) | P95: ${tel.control.p95LatencyMs}ms`
  );

  const canaryBreach = tel.canary.errorRate > 0.05 || tel.canary.p95LatencyMs > 600;
  const canaryColor = canaryBreach ? '\x1b[31m' : '\x1b[32m';
  console.log(
    ` Canary Variant:  ${canaryColor}${tel.canary.total} reqs | Errors: ${tel.canary.errors} (${(tel.canary.errorRate * 100).toFixed(1)}%) | P95: ${tel.canary.p95LatencyMs}ms\x1b[0m`
  );

  if (stats.chaosInjectedAt) {
    const chaosSecAgo = ((Date.now() - stats.chaosInjectedAt) / 1000).toFixed(1);
    console.log(` \x1b[31m⚠️  [CHAOS ACTIVE]\x1b[0m Injected ${(chaosRate * 100).toFixed(0)}% 500 error rate into Canary (${chaosSecAgo}s ago)`);
  }

  if (statusData?.rollbackReason) {
    console.log(` \x1b[31m🚨 [ROLLBACK REASON]\x1b[0m ${statusData.rollbackReason}`);
  }

  console.log(` Total Requests:  ${stats.totalSent} (200 OK: ${stats.status200}, 500 ERR: ${stats.status500})`);
  console.log('--------------------------------------------------------------------------------');

  // Check exit conditions
  if (exitOnFinish && (engineState === 'PROMOTED' || engineState === 'ROLLED_BACK')) {
    console.log(`\n[Simulator] Terminal state "${engineState}" reached. Finalizing...`);
    await stopSimulator(engineState);
  } else if (durationSec && parseFloat(elapsedSec) >= durationSec) {
    console.log(`\n[Simulator] Configured duration (${durationSec}s) elapsed. Finalizing...`);
    await stopSimulator(engineState);
  }
}

async function sendSingleRequest(): Promise<void> {
  const userId = userPool[Math.floor(Math.random() * userPool.length)];
  try {
    const res = await fetch(`${TARGET_APP_URL}/api/checkout?userId=${userId}`);
    const data: any = await res.json().catch(() => ({}));

    stats.totalSent++;
    stats.lastSecSent++;

    if (data.variant === 'canary') {
      stats.canaryRequests++;
    } else {
      stats.controlRequests++;
    }

    if (res.status === 200) {
      stats.status200++;
    } else if (res.status >= 500) {
      stats.status500++;
    } else {
      stats.otherStatus++;
    }
  } catch {
    // Ignore network dropouts
  }
}

async function checkAndInjectChaos(): Promise<void> {
  if (chaosAfterSec === null || stats.chaosInjectedAt !== null) {
    return;
  }

  const elapsedSec = (Date.now() - stats.startTime) / 1000;
  if (elapsedSec >= chaosAfterSec) {
    stats.chaosInjectedAt = Date.now();
    console.log(`\n\x1b[31;1m🔥 [CHAOS TRIGGERED]\x1b[0m Injecting ${(chaosRate * 100).toFixed(0)}% error rate into Canary via POST /chaos...`);
    try {
      await fetch(`${TARGET_APP_URL}/chaos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ failureRate: chaosRate, extraLatencyMs: chaosLatency }),
      });
    } catch {
      setChaosConfig({ failureRate: chaosRate, extraLatencyMs: chaosLatency });
    }
  }
}

async function stopSimulator(finalState: string): Promise<void> {
  if (isStopping) return;
  isStopping = true;

  if (trafficInterval) clearInterval(trafficInterval);
  if (displayInterval) clearInterval(displayInterval);

  console.log('\n[Simulator] Cleaning up chaos state...');
  try {
    await fetch(`${TARGET_APP_URL}/chaos/reset`, { method: 'POST' });
  } catch {
    resetChaos();
  }

  // Direct Flagsmith API live verification
  console.log('[Simulator] Querying live Flagsmith Admin API to verify live state...');
  try {
    const liveFlag = await flagsmithAdmin.discoverMultivariateFlag(envKey, featureTarget);
    console.log(`   - Flagsmith Feature:        ${liveFlag.featureName} (ID: ${liveFlag.featureId})`);
    console.log(`   - Live Canary Percentage:   ${liveFlag.canaryPercent}%`);

    if (finalState === 'ROLLED_BACK') {
      if (liveFlag.canaryPercent === 0) {
        console.log(`   ✅ Live Flagsmith Verification PASSED: Canary weight successfully confirmed at 0% in Flagsmith Cloud!`);
      } else {
        console.error(`   ❌ Flagsmith Verification Mismatch: Expected 0% but found ${liveFlag.canaryPercent}%`);
      }
    } else if (finalState === 'PROMOTED') {
      if (liveFlag.canaryPercent === 100) {
        console.log(`   ✅ Live Flagsmith Verification PASSED: Canary weight successfully confirmed at 100% in Flagsmith Cloud!`);
      }
    }
  } catch (err) {
    console.warn('[Simulator] Could not query Flagsmith Admin API directly for final check:', err);
  }

  console.log('\n================================================================');
  console.log(` 🏁 Simulation Finished (${finalState})`);
  console.log(`    Total Requests:   ${stats.totalSent}`);
  console.log(`    Control Requests: ${stats.controlRequests}`);
  console.log(`    Canary Requests:  ${stats.canaryRequests}`);
  console.log(`    200 OK:           ${stats.status200}`);
  console.log(`    500 Errors:       ${stats.status500}`);
  console.log('================================================================\n');

  if (targetServer) targetServer.close();
  if (controllerServer) controllerServer.close();

  process.exit(0);
}

// Graceful interrupt handling
process.on('SIGINT', () => {
  console.log('\n[Simulator] Interrupted via Ctrl+C. Resetting chaos and exiting...');
  stopSimulator('INTERRUPTED');
});

async function main() {
  console.log('================================================================');
  console.log(' FlagSentry: Autonomous Canary Traffic & Chaos Simulator');
  console.log('================================================================');
  console.log(`Rate:           ${reqRate} requests/second`);
  console.log(`User Pool:      ${USER_POOL_SIZE} deterministic IDs (user_1 .. user_${USER_POOL_SIZE})`);
  console.log(`Chaos After:    ${chaosAfterSec !== null ? `${chaosAfterSec}s (${(chaosRate * 100).toFixed(0)}% errors)` : 'Disabled'}`);
  console.log(`Mode:           ${isFastMode ? 'Fast Demo (5s per step)' : 'Standard Production Steps'}`);
  console.log(`Auto-Rollout:   ${autoRollout ? 'Yes' : 'No (Waiting for UI / Manual trigger)'}`);
  console.log(`Exit on Finish: ${exitOnFinish ? 'Yes' : 'No'}`);
  console.log('----------------------------------------------------------------\n');

  await ensureServicesRunning();

  // If auto-rollout requested, configure steps and trigger start
  if (autoRollout) {
    console.log('[Simulator] Triggering canary rollout start on Controller...');
    const fastSteps = [
      { weightPercent: 5, soakDurationSeconds: 5 },
      { weightPercent: 20, soakDurationSeconds: 5 },
      { weightPercent: 50, soakDurationSeconds: 5 },
      { weightPercent: 100, soakDurationSeconds: 5 },
    ];

    const standardSteps = [
      { weightPercent: 5, soakDurationSeconds: 15 },
      { weightPercent: 20, soakDurationSeconds: 20 },
      { weightPercent: 50, soakDurationSeconds: 25 },
      { weightPercent: 100, soakDurationSeconds: 15 },
    ];

    await fetch(`${CONTROLLER_URL}/rollout/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        steps: isFastMode ? fastSteps : standardSteps,
        guardrails: {
          maxErrorRate: 0.05, // 5%
          maxP95LatencyMs: 600,
          minSamples: 8,
        },
      }),
    });
    console.log('[Simulator] Canary rollout active!');
  }

  // Calculate batch interval for target requests/sec
  const intervalMs = 1000 / reqRate;
  stats.startTime = Date.now();

  // Traffic pump
  trafficInterval = setInterval(() => {
    sendSingleRequest();
    checkAndInjectChaos();
  }, intervalMs);

  // RPS calculator
  setInterval(() => {
    stats.currentRps = stats.lastSecSent;
    stats.lastSecSent = 0;
  }, 1000);

  // Live Terminal Dashboard Display
  displayInterval = setInterval(() => {
    renderDashboard();
  }, 2000);

  renderDashboard();
}

main().catch((err) => {
  console.error('[Simulator] Fatal error:', err);
  process.exit(1);
});
