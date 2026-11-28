/**
 * FlagSentry Controller Server
 *
 * REST & Server-Sent Events (SSE) API on port 4000:
 * - POST /telemetry (ingests samples from target app)
 * - POST /rollout/start (starts canary progression)
 * - POST /rollout/rollback (manual emergency kill-switch)
 * - GET /status (current state snapshot + audit logs)
 * - GET /events (SSE live stream emitting state updates every 1s and on every state change)
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { FlagsmithAdminClient } from './flagsmithAdmin.js';
import { TelemetryAggregator } from './telemetry.js';
import { CanaryEngine } from './canaryEngine.js';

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

export const app = express();
app.use(cors());
app.use(express.json());

const adminUrl =
  process.env.FLAGSMITH_ADMIN_URL || process.env.FLAGSMITH_API_URL || 'http://localhost:8000/api/v1';
const adminToken = process.env.FLAGSMITH_ADMIN_TOKEN || '';
const envKey = process.env.FLAGSMITH_ENV_KEY || '';
const featureTarget =
  process.env.FLAGSMITH_FEATURE_ID || process.env.FLAGSMITH_FEATURE_NAME || 'checkout_engine_v2';

export const flagsmithAdmin = new FlagsmithAdminClient({
  apiUrl: adminUrl,
  adminToken,
});

export const telemetry = new TelemetryAggregator(15);
export const engine = new CanaryEngine(flagsmithAdmin, telemetry, {
  envKey,
  featureIdOrName: featureTarget,
});

// 1. Ingest telemetry
app.post('/telemetry', (req: Request, res: Response): void => {
  const body = req.body;
  if (!body) {
    res.status(400).json({ error: 'Missing request body' });
    return;
  }

  if (Array.isArray(body)) {
    telemetry.recordBatch(body);
    res.status(200).json({ success: true, count: body.length });
    return;
  }

  const { variant, statusCode, latencyMs } = body;
  if (!variant || typeof statusCode !== 'number' || typeof latencyMs !== 'number') {
    res.status(400).json({
      error: 'Invalid telemetry format. Expected: { variant, statusCode, latencyMs }',
    });
    return;
  }

  telemetry.recordSample({ variant, statusCode, latencyMs });
  res.status(200).json({ success: true, count: 1 });
});

// 2. Start canary rollout
app.post('/rollout/start', async (req: Request, res: Response): Promise<void> => {
  try {
    const { steps, guardrails, envKey: customEnv, featureId } = req.body || {};
    const status = await engine.start({
      steps,
      guardrails,
      envKey: customEnv,
      featureIdOrName: featureId,
    });
    res.status(200).json({ success: true, status });
  } catch (err: any) {
    console.error('Error starting canary rollout:', err);
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// 3. Manual emergency rollback kill-switch
app.post('/rollout/rollback', async (req: Request, res: Response): Promise<void> => {
  try {
    const reason = req.body?.reason || 'Manual emergency kill-switch triggered from Control Plane';
    const status = await engine.rollback(reason);
    res.status(200).json({ success: true, status });
  } catch (err: any) {
    console.error('Error executing manual rollback:', err);
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});

// 4. Status snapshot
app.get('/status', (_req: Request, res: Response): void => {
  res.status(200).json(engine.getStatus());
});

// 5. Server-Sent Events (SSE) live updates
app.get('/events', (req: Request, res: Response): void => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders?.();

  // Send initial snapshot
  const sendData = (data: unknown) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  sendData(engine.getStatus());

  // Listen to engine state changes
  const unsubscribe = engine.onStateChange((status) => {
    sendData(status);
  });

  // Regular 1-second heartbeat & telemetry refresh
  const interval = setInterval(() => {
    sendData(engine.getStatus());
  }, 1000);

  req.on('close', () => {
    unsubscribe();
    clearInterval(interval);
    res.end();
  });
});

// Health check
app.get('/health', (_req: Request, res: Response): void => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: Date.now(),
    state: engine.getStatus().state,
  });
});

const PORT = Number(process.env.CONTROLLER_PORT || 4000);

// Only listen if executed directly
const isDirectEntry = Boolean(
  process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))
);

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST && isDirectEntry) {
  app.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(` 🛡️ FlagSentry Controller Server active on port ${PORT}`);
    console.log(`    - SSE Stream:  http://localhost:${PORT}/events`);
    console.log(`    - Status API:  http://localhost:${PORT}/status`);
    console.log(`    - Telemetry:   http://localhost:${PORT}/telemetry`);
    console.log(`========================================================`);
  });
}
