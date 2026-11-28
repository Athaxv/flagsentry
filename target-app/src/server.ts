/**
 * Target Demo App Express Server
 * FlagSentry Target App (Checkout Service)
 *
 * Demonstrates:
 * 1. Flagsmith Local Evaluation (@flagsmith/nodejs)
 * 2. Deterministic multivariate flag resolution (control vs canary)
 * 3. Chaos fault-injection isolated to canary traffic
 * 4. Non-blocking telemetry reporting to the Controller
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { resolveVariant, featureName } from './flagsmith.js';
import { applyChaos, getChaosConfig, setChaosConfig, resetChaos } from './chaos.js';
import { emitTelemetry } from './telemetryClient.js';

export { getChaosConfig, setChaosConfig, resetChaos };
export const app = express();
app.use(cors());
app.use(express.json());

// 1. Checkout API endpoint
app.get('/api/checkout', async (req: Request, res: Response): Promise<void> => {
  const startTime = Date.now();
  const userId = typeof req.query.userId === 'string' ? req.query.userId : 'anonymous_guest';

  // Local evaluation of multivariate flag
  const variant = await resolveVariant(userId);

  // Simulate realistic base checkout service processing latency (20ms - 40ms)
  const baseLatency = 20 + Math.floor(Math.random() * 20);
  await new Promise((r) => setTimeout(r, baseLatency));

  // Apply chaos (only affects canary variant)
  const chaosResult = applyChaos(variant, baseLatency);
  const totalLatencyMs = Date.now() - startTime;

  // Fire non-blocking telemetry receipt to FlagSentry Controller
  emitTelemetry({
    variant,
    statusCode: chaosResult.statusCode,
    latencyMs: totalLatencyMs,
  });

  // Set response headers and payload
  res.setHeader('X-Flag-Variant', variant);
  res.setHeader('X-Processing-Time-Ms', totalLatencyMs.toString());

  if (chaosResult.statusCode >= 500) {
    res.status(chaosResult.statusCode).json({
      error: 'Checkout processing failed in canary payment pipeline',
      variant,
      statusCode: chaosResult.statusCode,
      latencyMs: totalLatencyMs,
      userId,
      chaosInjected: chaosResult.isChaosInjected,
      timestamp: Date.now(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    orderId: `ord_${Math.random().toString(36).substring(2, 9)}`,
    variant,
    statusCode: 200,
    latencyMs: totalLatencyMs,
    userId,
    timestamp: Date.now(),
  });
});

// 2. POST /chaos (JSON body)
app.post('/chaos', (req: Request, res: Response): void => {
  const { failureRate, extraLatencyMs } = req.body || {};
  const updated = setChaosConfig({ failureRate, extraLatencyMs });
  console.log(`[Chaos] Updated configuration: failureRate=${updated.failureRate}, extraLatencyMs=${updated.extraLatencyMs}ms`);
  res.status(200).json({ success: true, chaos: updated });
});

// 3. POST /chaos/:rate (URL param)
app.post('/chaos/:rate', (req: Request, res: Response): void => {
  const rate = parseFloat(req.params.rate);
  const updated = setChaosConfig({ failureRate: isNaN(rate) ? 0 : rate });
  console.log(`[Chaos] Failure rate updated to ${updated.failureRate} via URL param`);
  res.status(200).json({ success: true, chaos: updated });
});

// 4. GET /chaos
app.get('/chaos', (_req: Request, res: Response): void => {
  res.status(200).json(getChaosConfig());
});

// 5. POST /chaos/reset
app.post('/chaos/reset', (_req: Request, res: Response): void => {
  const reset = resetChaos();
  res.status(200).json({ success: true, chaos: reset });
});

// 6. Health check
app.get('/health', (_req: Request, res: Response): void => {
  res.status(200).json({
    status: 'ok',
    service: 'target-app',
    featureTarget: featureName,
    localEvaluation: true,
    chaos: getChaosConfig(),
    uptime: process.uptime(),
  });
});

const PORT = Number(process.env.TARGET_APP_PORT || 3001);

const isDirectEntry = Boolean(
  process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))
);

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST && isDirectEntry) {
  app.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(` 🛍️ Target Demo App listening on port ${PORT}`);
    console.log(`    - Checkout API: http://localhost:${PORT}/api/checkout?userId=user_1`);
    console.log(`    - Chaos Config: http://localhost:${PORT}/chaos`);
    console.log(`    - Health Check: http://localhost:${PORT}/health`);
    console.log(`========================================================`);
  });
}
