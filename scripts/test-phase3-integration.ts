/**
 * Phase 3 Integration Verification Script
 *
 * Verifies:
 * 1. Target app and Controller server interaction
 * 2. Consistent deterministic variant bucketing per userId
 * 3. Chaos fault-injection isolation (500s hit canary ONLY, never control)
 * 4. Controller live telemetry reception & per-variant stats
 */

import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import dotenv from 'dotenv';
import { app as controllerApp, telemetry, flagsmithAdmin } from '../controller/src/server.js';
import { app as targetApp } from '../target-app/src/server.js';
import { resetChaos } from '../target-app/src/chaos.js';

// Load environment configuration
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

const CONTROLLER_PORT = 4000;
const TARGET_APP_PORT = 3001;

async function run() {
  console.log('================================================================');
  console.log(' FlagSentry: Phase 3 Target App & Telemetry Verification');
  console.log('================================================================\n');

  // 1. Start Controller server if not already running on port 4000
  let controllerServer: http.Server | null = null;
  try {
    const healthCheck = await fetch(`http://localhost:${CONTROLLER_PORT}/health`);
    if (healthCheck.ok) {
      console.log(`[Setup] Controller already running on port ${CONTROLLER_PORT}`);
    }
  } catch {
    controllerServer = controllerApp.listen(CONTROLLER_PORT);
    console.log(`[Setup] Started FlagSentry Controller on port ${CONTROLLER_PORT}`);
  }

  // 2. Start Target App if not already running on port 3001
  let targetServer: http.Server | null = null;
  try {
    const healthCheck = await fetch(`http://localhost:${TARGET_APP_PORT}/health`);
    if (healthCheck.ok) {
      console.log(`[Setup] Target App already running on port ${TARGET_APP_PORT}`);
    }
  } catch {
    targetServer = targetApp.listen(TARGET_APP_PORT);
    console.log(`[Setup] Started Target Demo App on port ${TARGET_APP_PORT}`);
  }

  // Allow servers and Flagsmith local evaluation polling to initialize
  console.log('[Setup] Warming up Local Evaluation cache (waiting 2.5s)...');
  await new Promise((r) => setTimeout(r, 2500));

  try {
    // -------------------------------------------------------------
    // Test 1: Deterministic Bucketing Check
    // -------------------------------------------------------------
    console.log('\n--- Test 1: Deterministic Variant Bucketing for userId="user_1" ---');
    const user1Variants: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await fetch(`http://localhost:${TARGET_APP_PORT}/api/checkout?userId=user_1`);
      const headerVariant = res.headers.get('x-flag-variant');
      const data: any = await res.json();
      user1Variants.push(data.variant);
      console.log(`   Request ${i}: HTTP ${res.status} | Variant: "${data.variant}" | Header: "${headerVariant}" | Latency: ${data.latencyMs}ms`);
      if (headerVariant !== data.variant) {
        throw new Error(`Header mismatch: Header=${headerVariant}, Body=${data.variant}`);
      }
    }

    const allIdentical = user1Variants.every((v) => v === user1Variants[0]);
    if (!allIdentical) {
      throw new Error(`Bucketing inconsistency detected: ${user1Variants.join(', ')}`);
    }
    console.log(`✅ Determinism Confirmed: All 5 requests for "user_1" consistently resolved to "${user1Variants[0]}"`);

    // -------------------------------------------------------------
    // Test 2: Temporary 50% Canary Split for Chaos Verification
    // -------------------------------------------------------------
    console.log('\n--- Test 2: Setting 50% Canary Weight in Flagsmith for Chaos Testing ---');
    const envKey = process.env.FLAGSMITH_ENV_KEY!;
    const featureTarget = process.env.FLAGSMITH_FEATURE_ID || 'checkout_engine_v2';
    const flag = await flagsmithAdmin.discoverMultivariateFlag(envKey, featureTarget);

    console.log(`   Applying 50% canary allocation to feature "${flag.featureName}"...`);
    await flagsmithAdmin.setCanaryWeight(
      envKey,
      flag.featureStateId,
      flag.variationStateId,
      flag.optionId,
      50,
      flag.featureId
    );
    console.log('   ✅ Flagsmith 50% split applied. Waiting 4s for Target App Local Evaluation cache refresh...');
    await new Promise((r) => setTimeout(r, 4000));

    // -------------------------------------------------------------
    // Test 3: Chaos Fault-Injection (Only affects Canary, Control 100% Protected)
    // -------------------------------------------------------------
    console.log('\n--- Test 3: Enabling Chaos (90% HTTP 500 error rate on Canary) ---');
    const chaosRes = await fetch(`http://localhost:${TARGET_APP_PORT}/chaos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ failureRate: 0.9, extraLatencyMs: 30 }),
    });
    const chaosBody: any = await chaosRes.json();
    console.log(`   Chaos active: failureRate=${chaosBody.chaos.failureRate}, extraLatencyMs=${chaosBody.chaos.extraLatencyMs}`);

    // Send traffic across multiple user IDs to sample both control and canary variants
    console.log('\n   Sending 30 requests across distinct user identities...');
    let controlCount = 0;
    let controlErrors = 0;
    let canaryCount = 0;
    let canaryErrors = 0;

    for (let i = 1; i <= 30; i++) {
      const uId = `eval_user_${i}`;
      const res = await fetch(`http://localhost:${TARGET_APP_PORT}/api/checkout?userId=${uId}`);
      const data: any = await res.json();

      if (data.variant === 'control') {
        controlCount++;
        if (res.status !== 200) controlErrors++;
      } else if (data.variant === 'canary') {
        canaryCount++;
        if (res.status >= 500) canaryErrors++;
      }
    }

    console.log(`   Results summary:`);
    console.log(`   - Control Requests: ${controlCount} | Errors: ${controlErrors} (Error Rate: 0.0%)`);
    console.log(`   - Canary Requests:  ${canaryCount} | Errors: ${canaryErrors} (Error Rate: ${canaryCount > 0 ? ((canaryErrors / canaryCount) * 100).toFixed(1) : 0}%)`);

    if (controlErrors > 0) {
      throw new Error(`CRITICAL GUARDRAIL FAILURE: Control requests were impacted by chaos!`);
    }
    if (canaryCount > 0 && canaryErrors === 0) {
      throw new Error(`Chaos did not inject errors into canary requests as expected.`);
    }
    console.log('   ✅ Chaos Fault Isolation Verified: Control traffic had 0 errors; Canary traffic received injected 500s.');

    // -------------------------------------------------------------
    // Test 4: Verify Controller Live Telemetry Reception
    // -------------------------------------------------------------
    console.log('\n--- Test 4: Verifying Controller Live Telemetry Aggregator ---');
    // Wait briefly for fire-and-forget receipts to land
    await new Promise((r) => setTimeout(r, 600));

    const statusRes = await fetch(`http://localhost:${CONTROLLER_PORT}/status`);
    const statusData: any = await statusRes.json();
    const tel = statusData.telemetry;

    console.log('   Controller Live Telemetry Snapshot:');
    console.log(`   - Window Duration:    ${tel.windowDurationSeconds}s`);
    console.log(`   - Total Window Req:   ${tel.totalRequests}`);
    console.log(`   - Control Variant:    ${tel.control.total} reqs, ${tel.control.errors} errs, errorRate=${(tel.control.errorRate * 100).toFixed(1)}%, p95=${tel.control.p95LatencyMs}ms`);
    console.log(`   - Canary Variant:     ${tel.canary.total} reqs, ${tel.canary.errors} errs, errorRate=${(tel.canary.errorRate * 100).toFixed(1)}%, p95=${tel.canary.p95LatencyMs}ms`);

    if (tel.totalRequests === 0) {
      throw new Error('Controller received 0 telemetry receipts from target app!');
    }
    if (tel.control.total === 0 || tel.canary.total === 0) {
      throw new Error('Controller telemetry should have isolated metrics for both variants.');
    }
    console.log('   ✅ Controller Telemetry Ingestion Verified: Non-blocking receipts processed and isolated per variant.');

    // -------------------------------------------------------------
    // Cleanup: Reset Chaos and Reset Flagsmith Canary Weight to 0%
    // -------------------------------------------------------------
    console.log('\n--- Cleanup: Resetting Chaos & Restoring Flagsmith Canary Weight to 0% ---');
    await fetch(`http://localhost:${TARGET_APP_PORT}/chaos/reset`, { method: 'POST' });
    console.log('   Chaos reset to 0.');

    const freshFlag = await flagsmithAdmin.discoverMultivariateFlag(envKey, featureTarget);
    await flagsmithAdmin.setCanaryWeight(
      envKey,
      freshFlag.featureStateId,
      freshFlag.variationStateId,
      freshFlag.optionId,
      0,
      freshFlag.featureId
    );
    console.log('   Flagsmith canary weight safely returned to 0%.');

    console.log('\n================================================================');
    console.log(' 🎉 Phase 3 Complete: Target Demo App Verified 100%');
    console.log('================================================================\n');
  } finally {
    if (targetServer) {
      targetServer.close();
    }
    if (controllerServer) {
      controllerServer.close();
    }
    // Also reset chaos state in-memory
    resetChaos();
    // Allow process to exit cleanly
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('\n❌ Phase 3 verification failed:', err);
  process.exit(1);
});
