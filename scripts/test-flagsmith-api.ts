import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { FlagsmithAdminClient } from '../controller/src/flagsmithAdmin.js';

// Load .env from workspace root or track-3 fallback
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), 'track-3/.env'),
  path.resolve(process.cwd(), '../track-3/.env'),
];

for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    console.log(`[test-flagsmith-api] Loaded environment configuration from: ${p}`);
    break;
  }
}

const adminUrl = process.env.FLAGSMITH_ADMIN_URL || process.env.FLAGSMITH_API_URL || 'http://localhost:8000/api/v1';
const adminToken = process.env.FLAGSMITH_ADMIN_TOKEN;
const envKey = process.env.FLAGSMITH_ENV_KEY;
const featureIdOrName = process.env.FLAGSMITH_FEATURE_ID || process.env.FLAGSMITH_FEATURE_NAME || 'checkout_engine_v2';

if (!adminToken) {
  console.error('❌ Error: FLAGSMITH_ADMIN_TOKEN is missing in .env');
  process.exit(1);
}
if (!envKey) {
  console.error('❌ Error: FLAGSMITH_ENV_KEY is missing in .env');
  process.exit(1);
}

console.log('================================================================');
console.log(' FlagSentry: Phase 1 Flagsmith Admin API Verification');
console.log('================================================================');
console.log(`API URL:        ${adminUrl}`);
console.log(`Environment:    ${envKey}`);
console.log(`Feature Target: ${featureIdOrName}`);
console.log('----------------------------------------------------------------');

async function run() {
  const client = new FlagsmithAdminClient({
    apiUrl: adminUrl,
    adminToken: adminToken!,
  });

  // Step 1: Discover multivariate flag
  console.log(`\n🔍 Step 1: Discovering multivariate flag for "${featureIdOrName}"...`);
  const flag = await client.discoverMultivariateFlag(envKey!, featureIdOrName);

  console.log('   ✅ Flag discovered successfully:');
  console.log(`      - Feature ID:        ${flag.featureId}`);
  console.log(`      - Feature Name:      ${flag.featureName}`);
  console.log(`      - Feature State ID:  ${flag.featureStateId}`);
  console.log(`      - Variation State ID:${flag.variationStateId}`);
  console.log(`      - Canary Option ID:  ${flag.optionId}`);
  console.log(`      - Current Canary %:  ${flag.canaryPercent}%`);

  // Step 2: Set Canary Weight to 15%
  console.log('\n🚀 Step 2: Setting canary weight to 15%...');
  const res15 = await client.setCanaryWeight(
    envKey!,
    flag.featureStateId,
    flag.variationStateId,
    flag.optionId,
    15,
    flag.featureId
  );

  console.log('   ✅ Successfully updated canary weight to 15%:');
  console.log(`      - Feature State ID:  ${res15.featureStateId}`);
  console.log(`      - Variation State ID:${res15.variationStateId}`);
  console.log(`      - Canary Allocation: ${res15.canaryPercent}%`);
  if (res15.versionUuid) {
    console.log(`      - Version UUID:      ${res15.versionUuid}`);
    console.log(`      - Published At:      ${res15.publishedAt}`);
  }

  // Step 3: Verify the update via fresh discovery query
  console.log('\n🔎 Step 3: Verifying canary weight via API query...');
  const verify15 = await client.discoverMultivariateFlag(envKey!, flag.featureId);
  if (verify15.canaryPercent !== 15) {
    throw new Error(`Verification failed! Expected 15%, but found ${verify15.canaryPercent}%`);
  }
  console.log(`   ✅ Confirmed: Canary weight is live at ${verify15.canaryPercent}%`);

  // Step 4: Reset Canary Weight to 0%
  console.log('\n🔄 Step 4: Resetting canary weight to 0%...');
  const res0 = await client.setCanaryWeight(
    envKey!,
    verify15.featureStateId,
    verify15.variationStateId,
    verify15.optionId,
    0,
    flag.featureId
  );

  console.log('   ✅ Successfully reset canary weight to 0%:');
  console.log(`      - Feature State ID:  ${res0.featureStateId}`);
  console.log(`      - Variation State ID:${res0.variationStateId}`);
  console.log(`      - Canary Allocation: ${res0.canaryPercent}%`);
  if (res0.versionUuid) {
    console.log(`      - Version UUID:      ${res0.versionUuid}`);
    console.log(`      - Published At:      ${res0.publishedAt}`);
  }

  // Step 5: Final verification
  console.log('\n🔎 Step 5: Verifying reset via API query...');
  const verify0 = await client.discoverMultivariateFlag(envKey!, flag.featureId);
  if (verify0.canaryPercent !== 0) {
    throw new Error(`Verification failed! Expected 0%, but found ${verify0.canaryPercent}%`);
  }
  console.log(`   ✅ Confirmed: Canary weight safely returned to ${verify0.canaryPercent}%`);

  console.log('\n================================================================');
  console.log(' 🎉 Phase 1 Complete: Flagsmith Admin API Client Verified 100%');
  console.log('================================================================\n');
}

run().catch((err) => {
  console.error('\n❌ Test execution failed:', err);
  process.exit(1);
});
