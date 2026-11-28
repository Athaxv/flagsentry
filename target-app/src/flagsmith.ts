/**
 * Flagsmith Client Configuration (Local Evaluation Mode)
 * FlagSentry Target App
 */

import { Flagsmith, DefaultFlag } from '@flagsmith/nodejs';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';

// Load environment configuration
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), 'track-3/.env'),
  path.resolve(process.cwd(), '../track-3/.env'),
];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

const serverKey = process.env.FLAGSMITH_SERVER_KEY || '';
const edgeUrl = process.env.FLAGSMITH_EDGE_URL || 'https://edge.api.flagsmith.com/api/v1/';
export const featureName = process.env.FLAGSMITH_FEATURE_NAME || 'checkout_engine_v2';

export const flagsmith = new Flagsmith({
  environmentKey: serverKey,
  apiUrl: edgeUrl,
  enableLocalEvaluation: true,
  environmentRefreshIntervalSeconds: 3,
  defaultFlagHandler: (_name: string) => {
    // Safe default fallback returning 'control'
    return new DefaultFlag('control', true);
  },
});

/**
 * Resolves feature variant ('control' | 'canary') for a specific user ID using Local Evaluation.
 */
export async function resolveVariant(userId: string): Promise<'control' | 'canary'> {
  try {
    const flags = await flagsmith.getIdentityFlags(userId);
    const rawValue = flags.getFeatureValue(featureName);

    if (typeof rawValue === 'string') {
      const clean = rawValue.replace(/^["']|["']$/g, '').trim().toLowerCase();
      if (clean === 'canary') {
        return 'canary';
      }
    }
    return 'control';
  } catch (err) {
    console.warn(`[Flagsmith] Error evaluating flags for user ${userId}, falling back to control:`, err);
    return 'control';
  }
}
