import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CanaryEngine } from '../canaryEngine.js';
import { TelemetryAggregator } from '../telemetry.js';
import { FlagsmithAdminClient } from '../flagsmithAdmin.js';

describe('CanaryEngine & Sliding-Window Telemetry', () => {
  let mockFlagsmith: FlagsmithAdminClient;
  let telemetry: TelemetryAggregator;
  let setCanaryWeightCalls: Array<{ percentage: number }>;

  beforeEach(() => {
    setCanaryWeightCalls = [];

    // Mock FlagsmithAdminClient
    mockFlagsmith = {
      discoverMultivariateFlag: vi.fn().mockResolvedValue({
        featureId: 306087,
        featureName: 'checkout_engine_v2',
        featureStateId: 1882046,
        variationStateId: 386941,
        optionId: 37397,
        canaryPercent: 0,
        controlValue: 'control',
        environmentId: 121188,
        environmentKey: 'N6giNbSYc4f3y3uMrwWfeq',
        projectId: 56659,
      }),
      setCanaryWeight: vi.fn().mockImplementation((envKey, fsId, varId, optId, pct, featId) => {
        setCanaryWeightCalls.push({ percentage: pct });
        return Promise.resolve({
          success: true,
          featureStateId: fsId,
          variationStateId: varId,
          optionId: optId,
          canaryPercent: pct,
        });
      }),
    } as unknown as FlagsmithAdminClient;

    telemetry = new TelemetryAggregator(15);
  });

  it('Test A: Healthy samples advance 5% -> 20% -> 50% -> 100% and finish in PROMOTED', async () => {
    const steps = [
      { weightPercent: 5, soakDurationSeconds: 0.02 },
      { weightPercent: 20, soakDurationSeconds: 0.02 },
      { weightPercent: 50, soakDurationSeconds: 0.02 },
      { weightPercent: 100, soakDurationSeconds: 0.02 },
    ];

    const engine = new CanaryEngine(mockFlagsmith, telemetry, {
      steps,
      guardrails: {
        maxErrorRate: 0.05,
        maxP95LatencyMs: 500,
        minSamples: 5,
      },
      tickIntervalMs: 10000, // manual tick testing
    });

    // 1. Start rollout
    await engine.start();
    expect(engine.getStatus().state).toBe('RUNNING');
    expect(engine.getStatus().currentWeightPercent).toBe(5);
    expect(setCanaryWeightCalls[0].percentage).toBe(5);

    // 2. Feed 20 healthy samples for canary and control
    for (let i = 0; i < 20; i++) {
      telemetry.recordSample({ variant: 'canary', statusCode: 200, latencyMs: 45 });
      telemetry.recordSample({ variant: 'control', statusCode: 200, latencyMs: 40 });
    }

    // Advance through Step 1 -> 2 (to 20%)
    await new Promise((r) => setTimeout(r, 25));
    await engine.tick();
    expect(engine.getStatus().currentWeightPercent).toBe(20);
    expect(setCanaryWeightCalls[1].percentage).toBe(20);

    // Advance through Step 2 -> 3 (to 50%)
    await new Promise((r) => setTimeout(r, 25));
    await engine.tick();
    expect(engine.getStatus().currentWeightPercent).toBe(50);
    expect(setCanaryWeightCalls[2].percentage).toBe(50);

    // Advance through Step 3 -> 4 (to 100%)
    await new Promise((r) => setTimeout(r, 25));
    await engine.tick();
    expect(engine.getStatus().currentWeightPercent).toBe(100);
    expect(setCanaryWeightCalls[3].percentage).toBe(100);

    // Final soak completed -> PROMOTED
    await new Promise((r) => setTimeout(r, 25));
    await engine.tick();
    const finalStatus = engine.getStatus();
    expect(finalStatus.state).toBe('PROMOTED');
    expect(finalStatus.currentWeightPercent).toBe(100);

    // Verify all 4 weight promotions occurred in exact sequence
    expect(setCanaryWeightCalls.map((c) => c.percentage)).toEqual([5, 20, 50, 100]);

    // Verify audit log has complete trace
    const auditActions = finalStatus.auditLog.map((e) => e.action);
    expect(auditActions).toContain('ROLLOUT_STARTED');
    expect(auditActions).toContain('STEP_PROMOTED');
    expect(auditActions).toContain('ROLLOUT_COMPLETED');
  });

  it('Test B: High canary error rate (>5%) triggers immediate ROLLED_BACK and calls setCanaryWeight(..., 0)', async () => {
    const engine = new CanaryEngine(mockFlagsmith, telemetry, {
      steps: [
        { weightPercent: 5, soakDurationSeconds: 10 },
        { weightPercent: 20, soakDurationSeconds: 10 },
      ],
      guardrails: {
        maxErrorRate: 0.05, // 5%
        maxP95LatencyMs: 800,
        minSamples: 5,
      },
      tickIntervalMs: 10000,
    });

    await engine.start();
    expect(engine.getStatus().state).toBe('RUNNING');
    expect(setCanaryWeightCalls[0].percentage).toBe(5);

    // Feed healthy control traffic
    for (let i = 0; i < 20; i++) {
      telemetry.recordSample({ variant: 'control', statusCode: 200, latencyMs: 30 });
    }

    // Feed canary traffic with 2 HTTP 500 errors out of 10 requests (20% error rate > 5% guardrail)
    for (let i = 0; i < 8; i++) {
      telemetry.recordSample({ variant: 'canary', statusCode: 200, latencyMs: 50 });
    }
    telemetry.recordSample({ variant: 'canary', statusCode: 500, latencyMs: 55 });
    telemetry.recordSample({ variant: 'canary', statusCode: 500, latencyMs: 60 });

    // Tick to evaluate guardrails
    await engine.tick();

    const status = engine.getStatus();
    expect(status.state).toBe('ROLLED_BACK');
    expect(status.currentWeightPercent).toBe(0);
    expect(status.rollbackReason).toMatch(/breached maximum threshold of 5\.0%/);

    // Verify setCanaryWeight was called with 0% allocation
    const lastCall = setCanaryWeightCalls[setCanaryWeightCalls.length - 1];
    expect(lastCall.percentage).toBe(0);

    // Verify audit log recorded the failure and rollback
    const rollbackEntry = status.auditLog.find((e) => e.action === 'GUARDRAIL_BREACH_ROLLBACK');
    expect(rollbackEntry).toBeDefined();
    expect(rollbackEntry?.details).toContain('Canary error rate 20.0%');
  });

  it('Test C: High canary p95 latency triggers immediate ROLLED_BACK', async () => {
    const engine = new CanaryEngine(mockFlagsmith, telemetry, {
      steps: [{ weightPercent: 5, soakDurationSeconds: 10 }],
      guardrails: {
        maxErrorRate: 0.1,
        maxP95LatencyMs: 250, // 250ms threshold
        minSamples: 5,
      },
      tickIntervalMs: 10000,
    });

    await engine.start();

    // Inject 10 samples with latency 400ms (> 250ms guardrail)
    for (let i = 0; i < 10; i++) {
      telemetry.recordSample({ variant: 'canary', statusCode: 200, latencyMs: 400 });
    }

    await engine.tick();

    const status = engine.getStatus();
    expect(status.state).toBe('ROLLED_BACK');
    expect(status.rollbackReason).toContain('breached maximum threshold of 250ms');
    expect(setCanaryWeightCalls[setCanaryWeightCalls.length - 1].percentage).toBe(0);
  });

  it('Test D: Telemetry sliding window correctly isolates variant metrics and calculates p95', () => {
    const agg = new TelemetryAggregator(15);

    // Ingest 20 control samples with latencies 10, 20, ... 200
    for (let i = 1; i <= 20; i++) {
      agg.recordSample({ variant: 'control', statusCode: 200, latencyMs: i * 10 });
    }

    // Ingest 10 canary samples, 2 with 500 status code
    for (let i = 1; i <= 8; i++) {
      agg.recordSample({ variant: 'canary', statusCode: 200, latencyMs: 100 });
    }
    agg.recordSample({ variant: 'canary', statusCode: 502, latencyMs: 120 });
    agg.recordSample({ variant: 'canary', statusCode: 504, latencyMs: 130 });

    const snapshot = agg.getSnapshot();

    // Control isolation check
    expect(snapshot.control.total).toBe(20);
    expect(snapshot.control.errors).toBe(0);
    expect(snapshot.control.errorRate).toBe(0);
    expect(snapshot.control.p95LatencyMs).toBe(200);

    // Canary isolation check
    expect(snapshot.canary.total).toBe(10);
    expect(snapshot.canary.errors).toBe(2);
    expect(snapshot.canary.errorRate).toBe(0.2); // 20%
    expect(snapshot.canary.p95LatencyMs).toBe(130);
  });

  it('Test E: Manual rollback emergency kill-switch works from IDLE or RUNNING', async () => {
    const engine = new CanaryEngine(mockFlagsmith, telemetry, {
      steps: [{ weightPercent: 10, soakDurationSeconds: 15 }],
    });

    await engine.start();
    expect(engine.getStatus().state).toBe('RUNNING');

    const rollbackStatus = await engine.rollback('Operator pressed red kill switch');
    expect(rollbackStatus.state).toBe('ROLLED_BACK');
    expect(rollbackStatus.rollbackReason).toBe('Operator pressed red kill switch');
    expect(setCanaryWeightCalls[setCanaryWeightCalls.length - 1].percentage).toBe(0);
  });
});
