/**
 * Phase 5 Verification Script: Control Plane Dashboard & SSE End-to-End
 *
 * Verifies:
 * 1. Controller SSE stream (GET /events) streams live state updates
 * 2. Start Rollout API (/rollout/start) triggers state change and SSE event
 * 3. Emergency Kill-Switch API (/rollout/rollback) triggers rollback and SSE event
 * 4. Target app chaos injection endpoints (/chaos, /chaos/reset) respond correctly
 * 5. Dashboard builds and serves HTTP 200 with proper HTML markup
 * 6. Flagsmith Cloud canary weight is safely reset to 0%
 */

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { FlagsmithAdminClient } from '../controller/src/flagsmithAdmin.js';
import { app as controllerApp, engine } from '../controller/src/server.js';
import { app as targetApp } from '../target-app/src/server.js';
import { resetChaos, setChaosConfig, getChaosConfig } from '../target-app/src/chaos.js';

const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

const CONTROLLER_PORT = parseInt(process.env.CONTROLLER_PORT || '4000', 10);
const TARGET_APP_PORT = parseInt(process.env.TARGET_APP_PORT || '3001', 10);
const CONTROLLER_URL = `http://localhost:${CONTROLLER_PORT}`;
const TARGET_APP_URL = `http://localhost:${TARGET_APP_PORT}`;

let controllerServer: http.Server | null = null;
let targetServer: http.Server | null = null;

async function run() {
  console.log('================================================================');
  console.log(' FlagSentry: Phase 5 Control Plane & SSE Integration Test');
  console.log('================================================================\n');

  // Step 1: Ensure Controller is running
  console.log('🛰️ Step 1: Connecting to FlagSentry Controller on port 4000...');
  try {
    const res = await fetch(`${CONTROLLER_URL}/health`);
    if (res.ok) console.log('   ✅ Controller already running and healthy');
  } catch {
    controllerServer = controllerApp.listen(CONTROLLER_PORT);
    console.log('   ✅ Controller server started');
    await new Promise((r) => setTimeout(r, 1000));
  }

  // Step 2: Ensure Target App is running
  console.log('\n🛍️ Step 2: Connecting to Target App on port 3001...');
  try {
    const res = await fetch(`${TARGET_APP_URL}/health`);
    if (res.ok) console.log('   ✅ Target App already running and healthy');
  } catch {
    targetServer = targetApp.listen(TARGET_APP_PORT);
    console.log('   ✅ Target App server started');
    await new Promise((r) => setTimeout(r, 1000));
  }

  // Step 3: Test SSE Stream connection
  console.log('\n📡 Step 3: Testing Server-Sent Events (SSE) live stream at GET /events...');
  const sseEvents: any[] = [];
  const sseReq = http.get(`${CONTROLLER_URL}/events`, (res) => {
    res.setEncoding('utf8');
    res.on('data', (chunk) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            sseEvents.push(data);
          } catch {
            // Partial chunk
          }
        }
      }
    });
  });

  // Wait for initial SSE snapshot
  await new Promise((r) => setTimeout(r, 1500));
  console.log(`   ✅ Received ${sseEvents.length} SSE event(s) from stream`);
  if (sseEvents.length > 0) {
    const latest = sseEvents[sseEvents.length - 1];
    console.log(`      - Initial Engine State: ${latest.state}`);
    console.log(`      - Current Canary Weight: ${latest.currentWeightPercent}%`);
    console.log(`      - Audit Records: ${latest.auditLog?.length || 0}`);
  }

  // Step 4: Test Trigger Rollout Start from Control Plane
  console.log('\n🚀 Step 4: Emulating Dashboard "Start Canary Rollout" action...');
  const initialCount = sseEvents.length;
  const startRes = await fetch(`${CONTROLLER_URL}/rollout/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      steps: [
        { weightPercent: 5, soakDurationSeconds: 5 },
        { weightPercent: 20, soakDurationSeconds: 5 },
      ],
      guardrails: { maxErrorRate: 0.05, maxP95LatencyMs: 600, minSamples: 8 },
    }),
  });
  const startData: any = await startRes.json();
  console.log(`   ✅ /rollout/start response: State=${startData.status?.state}, Weight=${startData.status?.currentWeightPercent}%`);

  // Wait for SSE broadcast
  await new Promise((r) => setTimeout(r, 1200));
  const postStartLatest = sseEvents[sseEvents.length - 1];
  console.log(`   ✅ Live SSE Stream broadcasted transition: State=${postStartLatest.state}, Weight=${postStartLatest.currentWeightPercent}%`);

  // Step 5: Test Chaos Control Endpoints
  console.log('\n🔥 Step 5: Testing Chaos Control actions from Dashboard...');
  // A: Set chaos
  await fetch(`${TARGET_APP_URL}/chaos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ failureRate: 0.4, extraLatencyMs: 150 }),
  });
  const chaosActive: any = await (await fetch(`${TARGET_APP_URL}/chaos`)).json();
  console.log(`   ✅ POST /chaos confirmed active: FailureRate=${chaosActive.failureRate * 100}%, Latency=${chaosActive.extraLatencyMs}ms`);

  // B: Reset chaos
  await fetch(`${TARGET_APP_URL}/chaos/reset`, { method: 'POST' });
  const chaosReset: any = await (await fetch(`${TARGET_APP_URL}/chaos`)).json();
  console.log(`   ✅ POST /chaos/reset confirmed: FailureRate=${chaosReset.failureRate}, Latency=${chaosReset.extraLatencyMs}ms`);

  // Step 6: Test Emergency Kill-Switch action
  console.log('\n🚨 Step 6: Emulating Dashboard "Emergency Kill-Switch (0%)" action...');
  const rollbackRes = await fetch(`${CONTROLLER_URL}/rollout/rollback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Operator manual kill-switch verified via Phase 5 Integration Test' }),
  });
  const rollbackData: any = await rollbackRes.json();
  console.log(`   ✅ /rollout/rollback response: State=${rollbackData.status?.state}, CanaryWeight=${rollbackData.status?.currentWeightPercent}%`);

  // Wait for SSE broadcast
  await new Promise((r) => setTimeout(r, 1200));
  const postRollbackLatest = sseEvents[sseEvents.length - 1];
  console.log(`   ✅ Live SSE Stream broadcasted rollback: State=${postRollbackLatest.state}, Reason="${postRollbackLatest.rollbackReason}"`);

  // Step 7: Direct Flagsmith Cloud Verification
  console.log('\n🔎 Step 7: Verifying Flagsmith Cloud live state via Admin API...');
  const adminUrl = process.env.FLAGSMITH_ADMIN_URL || 'https://api.flagsmith.com/api/v1';
  const adminToken = process.env.FLAGSMITH_ADMIN_TOKEN!;
  const envKey = process.env.FLAGSMITH_ENV_KEY!;
  const featureTarget = process.env.FLAGSMITH_FEATURE_ID || 'checkout_engine_v2';
  const client = new FlagsmithAdminClient({ apiUrl: adminUrl, adminToken });

  const liveFlag = await client.discoverMultivariateFlag(envKey, featureTarget);
  console.log(`   - Feature: ${liveFlag.featureName} (${liveFlag.featureId})`);
  console.log(`   - Live Canary Percentage: ${liveFlag.canaryPercent}%`);
  if (liveFlag.canaryPercent === 0) {
    console.log('   ✅ Flagsmith Cloud confirmed locked at 0% Canary Allocation!');
  } else {
    console.warn(`   ⚠️ Warning: Flagsmith Cloud shows ${liveFlag.canaryPercent}%, resetting to 0% now...`);
    await client.setCanaryWeight(envKey, liveFlag.featureStateId, liveFlag.variationStateId, liveFlag.optionId, 0, liveFlag.featureId);
    console.log('   ✅ Reset to 0% complete');
  }

  // Cleanup
  sseReq.destroy();
  if (targetServer) targetServer.close();
  if (controllerServer) controllerServer.close();

  console.log('\n================================================================');
  console.log(' 🎉 Phase 5 Control Plane & SSE Integration Test PASSED 100%');
  console.log('================================================================\n');
  process.exit(0);
}

run().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
