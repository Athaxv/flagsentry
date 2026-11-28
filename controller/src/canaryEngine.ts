/**
 * CanaryEngine
 * FlagSentry Autonomous Canary Rollout Engine
 *
 * Implements the canary rollout state machine:
 * IDLE -> RUNNING -> PROMOTED | ROLLED_BACK
 *
 * Runs a continuous tick loop (default 1.5s):
 * - Evaluates isolated canary guardrails (error rate and p95 latency)
 * - Automatically advances weight steps (5% -> 20% -> 50% -> 100%) after soak duration
 * - Immediately triggers rollback to 0% in Flagsmith if any guardrail breaches
 * - Maintains an immutable audit log of all mutations and evaluations
 */

import { DiscoveredMultivariateFlag, FlagsmithAdminClient } from './flagsmithAdmin.js';
import { TelemetryAggregator, TelemetrySnapshot, VariantMetrics } from './telemetry.js';

export type CanaryState = 'IDLE' | 'RUNNING' | 'PROMOTED' | 'ROLLED_BACK';

export interface RolloutStep {
  weightPercent: number;
  soakDurationSeconds: number;
}

export interface GuardrailConfig {
  maxErrorRate: number; // e.g. 0.05 for 5%
  maxP95LatencyMs: number; // e.g. 500 ms
  minSamples: number; // e.g. 10 samples before evaluating guardrails
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  isoTimestamp: string;
  fromState: CanaryState;
  toState: CanaryState;
  action: string;
  details: string;
  weightPercent: number;
  flagsmithMutation?: {
    featureStateId: number;
    variationStateId: number;
    optionId: number;
    percentage: number;
    versionUuid?: string;
  };
  metrics?: {
    canary: VariantMetrics;
    control: VariantMetrics;
  };
  reason?: string;
}

export interface CanaryEngineConfig {
  envKey?: string;
  featureIdOrName?: string | number;
  steps?: RolloutStep[];
  guardrails?: GuardrailConfig;
  tickIntervalMs?: number;
}

export interface CanaryStatus {
  state: CanaryState;
  currentStepIndex: number;
  currentWeightPercent: number;
  steps: RolloutStep[];
  stepStartedAt: number | null;
  stepSoakRemainingSeconds: number;
  guardrails: GuardrailConfig;
  featureTarget: {
    featureId: number;
    featureName: string;
    featureStateId: number;
    variationStateId: number;
    optionId: number;
    environmentKey: string;
  } | null;
  lastEvaluationReason: string | null;
  rollbackReason: string | null;
  auditLog: AuditLogEntry[];
  telemetry: TelemetrySnapshot;
}

export class CanaryEngine {
  private flagsmithClient: FlagsmithAdminClient;
  private telemetry: TelemetryAggregator;

  private state: CanaryState = 'IDLE';
  private currentStepIndex: number = 0;
  private currentWeightPercent: number = 0;
  private stepStartedAt: number | null = null;
  private lastEvaluationReason: string | null = null;
  private rollbackReason: string | null = null;

  private steps: RolloutStep[] = [
    { weightPercent: 5, soakDurationSeconds: 15 },
    { weightPercent: 20, soakDurationSeconds: 20 },
    { weightPercent: 50, soakDurationSeconds: 25 },
    { weightPercent: 100, soakDurationSeconds: 15 },
  ];

  private guardrails: GuardrailConfig = {
    maxErrorRate: 0.05, // 5%
    maxP95LatencyMs: 600, // 600 ms
    minSamples: 10,
  };

  private envKey: string;
  private featureIdOrName: string | number;
  private featureTarget: DiscoveredMultivariateFlag | null = null;

  private tickIntervalMs: number = 1500;
  private timer: NodeJS.Timeout | null = null;
  private isTicking: boolean = false;

  private auditLog: AuditLogEntry[] = [];
  private stateChangeListeners: Set<(status: CanaryStatus) => void> = new Set();

  constructor(
    flagsmithClient: FlagsmithAdminClient,
    telemetry: TelemetryAggregator,
    config?: CanaryEngineConfig
  ) {
    this.flagsmithClient = flagsmithClient;
    this.telemetry = telemetry;

    this.envKey = config?.envKey || process.env.FLAGSMITH_ENV_KEY || '';
    this.featureIdOrName =
      config?.featureIdOrName ||
      process.env.FLAGSMITH_FEATURE_ID ||
      process.env.FLAGSMITH_FEATURE_NAME ||
      'checkout_engine_v2';

    if (config?.steps && config.steps.length > 0) {
      this.steps = config.steps;
    }
    if (config?.guardrails) {
      this.guardrails = { ...this.guardrails, ...config.guardrails };
    }
    if (config?.tickIntervalMs) {
      this.tickIntervalMs = config.tickIntervalMs;
    }
  }

  /**
   * Starts a canary rollout progression.
   */
  public async start(config?: Partial<CanaryEngineConfig>): Promise<CanaryStatus> {
    if (this.state === 'RUNNING') {
      return this.getStatus();
    }

    if (config?.steps && config.steps.length > 0) {
      this.steps = config.steps;
    }
    if (config?.guardrails) {
      this.guardrails = { ...this.guardrails, ...config.guardrails };
    }
    if (config?.envKey) {
      this.envKey = config.envKey;
    }
    if (config?.featureIdOrName) {
      this.featureIdOrName = config.featureIdOrName;
    }

    // Discover the flag if not yet discovered
    if (!this.featureTarget) {
      this.featureTarget = await this.flagsmithClient.discoverMultivariateFlag(
        this.envKey,
        this.featureIdOrName
      );
    }

    const previousState = this.state;
    this.state = 'RUNNING';
    this.currentStepIndex = 0;
    this.rollbackReason = null;
    this.lastEvaluationReason = 'Rollout started at Step 0';
    this.stepStartedAt = Date.now();
    this.telemetry.reset();

    const targetStep = this.steps[0];
    this.currentWeightPercent = targetStep.weightPercent;

    // Apply first step weight in Flagsmith
    const mutationRes = await this.flagsmithClient.setCanaryWeight(
      this.envKey,
      this.featureTarget.featureStateId,
      this.featureTarget.variationStateId,
      this.featureTarget.optionId,
      targetStep.weightPercent,
      this.featureTarget.featureId
    );

    // Update target pointers if new version IDs were returned
    if (mutationRes.featureStateId) {
      this.featureTarget.featureStateId = mutationRes.featureStateId;
    }
    if (mutationRes.variationStateId) {
      this.featureTarget.variationStateId = mutationRes.variationStateId;
    }

    this.recordAudit({
      fromState: previousState,
      toState: 'RUNNING',
      action: 'ROLLOUT_STARTED',
      details: `Started canary rollout at ${targetStep.weightPercent}% weight (Step 1/${this.steps.length}, soak: ${targetStep.soakDurationSeconds}s)`,
      weightPercent: targetStep.weightPercent,
      flagsmithMutation: {
        featureStateId: this.featureTarget.featureStateId,
        variationStateId: this.featureTarget.variationStateId,
        optionId: this.featureTarget.optionId,
        percentage: targetStep.weightPercent,
        versionUuid: mutationRes.versionUuid,
      },
    });

    this.startTimer();
    this.notifyStateChange();
    return this.getStatus();
  }

  /**
   * Internal tick evaluation loop executed every 1.5s (or configured interval).
   */
  public async tick(): Promise<void> {
    if (this.state !== 'RUNNING' || this.isTicking) {
      return;
    }

    this.isTicking = true;
    try {
      const now = Date.now();
      const snapshot = this.telemetry.getSnapshot(now);
      const canary = snapshot.canary;
      const control = snapshot.control;

      // 1. Guardrail Evaluations (once minSamples threshold is reached)
      if (canary.total >= this.guardrails.minSamples) {
        // A. Error Rate Guardrail Check
        if (canary.errorRate > this.guardrails.maxErrorRate) {
          const reason = `Canary error rate ${(canary.errorRate * 100).toFixed(1)}% (${canary.errors}/${canary.total} 5xx) breached maximum threshold of ${(this.guardrails.maxErrorRate * 100).toFixed(1)}%`;
          await this.rollback(reason, { canary, control });
          return;
        }

        // B. Latency Guardrail Check
        if (canary.p95LatencyMs > this.guardrails.maxP95LatencyMs) {
          const reason = `Canary p95 latency ${canary.p95LatencyMs}ms breached maximum threshold of ${this.guardrails.maxP95LatencyMs}ms`;
          await this.rollback(reason, { canary, control });
          return;
        }
      }

      // 2. Soak Duration Progression Check
      const currentStep = this.steps[this.currentStepIndex];
      const elapsedSeconds = this.stepStartedAt ? (now - this.stepStartedAt) / 1000 : 0;

      if (elapsedSeconds >= currentStep.soakDurationSeconds) {
        if (this.currentStepIndex < this.steps.length - 1) {
          // Advance to next step
          this.currentStepIndex++;
          const nextStep = this.steps[this.currentStepIndex];
          this.currentWeightPercent = nextStep.weightPercent;
          this.stepStartedAt = now;
          this.lastEvaluationReason = `Soak duration (${currentStep.soakDurationSeconds}s) satisfied. Advancing to ${nextStep.weightPercent}%`;

          if (this.featureTarget) {
            const mutation = await this.flagsmithClient.setCanaryWeight(
              this.envKey,
              this.featureTarget.featureStateId,
              this.featureTarget.variationStateId,
              this.featureTarget.optionId,
              nextStep.weightPercent,
              this.featureTarget.featureId
            );

            if (mutation.featureStateId) {
              this.featureTarget.featureStateId = mutation.featureStateId;
            }
            if (mutation.variationStateId) {
              this.featureTarget.variationStateId = mutation.variationStateId;
            }

            this.recordAudit({
              fromState: 'RUNNING',
              toState: 'RUNNING',
              action: 'STEP_PROMOTED',
              details: `Advanced to Step ${this.currentStepIndex + 1}/${this.steps.length} (${nextStep.weightPercent}% canary, soak: ${nextStep.soakDurationSeconds}s)`,
              weightPercent: nextStep.weightPercent,
              metrics: { canary, control },
              flagsmithMutation: {
                featureStateId: this.featureTarget.featureStateId,
                variationStateId: this.featureTarget.variationStateId,
                optionId: this.featureTarget.optionId,
                percentage: nextStep.weightPercent,
                versionUuid: mutation.versionUuid,
              },
            });
          }
        } else {
          // Final step completed successfully: Promote fully
          const previousState = this.state;
          this.state = 'PROMOTED';
          this.stopTimer();
          this.lastEvaluationReason = `Final soak duration satisfied at ${currentStep.weightPercent}%. Canary successfully promoted!`;

          this.recordAudit({
            fromState: previousState,
            toState: 'PROMOTED',
            action: 'ROLLOUT_COMPLETED',
            details: `Canary rollout fully completed and promoted to 100% traffic allocation`,
            weightPercent: this.currentWeightPercent,
            metrics: { canary, control },
          });
        }
      } else {
        this.lastEvaluationReason = `Soaking at ${currentStep.weightPercent}% (${Math.max(0, Math.ceil(currentStep.soakDurationSeconds - elapsedSeconds))}s remaining). Samples: ${canary.total}, Error Rate: ${(canary.errorRate * 100).toFixed(1)}%, P95: ${canary.p95LatencyMs}ms`;
      }

      this.notifyStateChange();
    } finally {
      this.isTicking = false;
    }
  }

  /**
   * Immediately rolls back canary weight to 0% via Flagsmith Admin API.
   */
  public async rollback(
    reason: string,
    metrics?: { canary: VariantMetrics; control: VariantMetrics }
  ): Promise<CanaryStatus> {
    const previousState = this.state;
    this.state = 'ROLLED_BACK';
    this.rollbackReason = reason;
    this.lastEvaluationReason = `Rollback triggered: ${reason}`;
    this.currentWeightPercent = 0;
    this.stopTimer();

    let mutationDetails: AuditLogEntry['flagsmithMutation'] | undefined;

    if (this.featureTarget) {
      try {
        const mutation = await this.flagsmithClient.setCanaryWeight(
          this.envKey,
          this.featureTarget.featureStateId,
          this.featureTarget.variationStateId,
          this.featureTarget.optionId,
          0,
          this.featureTarget.featureId
        );

        if (mutation.featureStateId) {
          this.featureTarget.featureStateId = mutation.featureStateId;
        }
        if (mutation.variationStateId) {
          this.featureTarget.variationStateId = mutation.variationStateId;
        }

        mutationDetails = {
          featureStateId: this.featureTarget.featureStateId,
          variationStateId: this.featureTarget.variationStateId,
          optionId: this.featureTarget.optionId,
          percentage: 0,
          versionUuid: mutation.versionUuid,
        };
      } catch (err: any) {
        console.error('Failed to set canary weight to 0 during rollback:', err);
      }
    }

    this.recordAudit({
      fromState: previousState,
      toState: 'ROLLED_BACK',
      action: 'GUARDRAIL_BREACH_ROLLBACK',
      details: reason,
      weightPercent: 0,
      reason,
      metrics,
      flagsmithMutation: mutationDetails,
    });

    this.notifyStateChange();
    return this.getStatus();
  }

  /**
   * Returns current immutable status snapshot.
   */
  public getStatus(): CanaryStatus {
    const now = Date.now();
    const currentStep = this.steps[this.currentStepIndex] || this.steps[0];
    const elapsedSeconds = this.stepStartedAt && this.state === 'RUNNING' ? (now - this.stepStartedAt) / 1000 : 0;
    const remainingSeconds = this.state === 'RUNNING' ? Math.max(0, Math.ceil(currentStep.soakDurationSeconds - elapsedSeconds)) : 0;

    return {
      state: this.state,
      currentStepIndex: this.currentStepIndex,
      currentWeightPercent: this.currentWeightPercent,
      steps: this.steps,
      stepStartedAt: this.stepStartedAt,
      stepSoakRemainingSeconds: remainingSeconds,
      guardrails: this.guardrails,
      featureTarget: this.featureTarget
        ? {
            featureId: this.featureTarget.featureId,
            featureName: this.featureTarget.featureName,
            featureStateId: this.featureTarget.featureStateId,
            variationStateId: this.featureTarget.variationStateId,
            optionId: this.featureTarget.optionId,
            environmentKey: this.featureTarget.environmentKey,
          }
        : null,
      lastEvaluationReason: this.lastEvaluationReason,
      rollbackReason: this.rollbackReason,
      auditLog: [...this.auditLog],
      telemetry: this.telemetry.getSnapshot(now),
    };
  }

  /**
   * Subscribes to real-time status changes.
   */
  public onStateChange(listener: (status: CanaryStatus) => void): () => void {
    this.stateChangeListeners.add(listener);
    return () => {
      this.stateChangeListeners.delete(listener);
    };
  }

  private notifyStateChange(): void {
    const status = this.getStatus();
    for (const listener of this.stateChangeListeners) {
      try {
        listener(status);
      } catch (err) {
        console.error('Error in CanaryEngine state listener:', err);
      }
    }
  }

  private recordAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'isoTimestamp'>): void {
    const timestamp = Date.now();
    const id = `audit_${timestamp}_${Math.random().toString(36).substring(2, 7)}`;
    this.auditLog.unshift({
      id,
      timestamp,
      isoTimestamp: new Date(timestamp).toISOString(),
      ...entry,
    });
  }

  private startTimer(): void {
    this.stopTimer();
    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('Error during CanaryEngine tick loop:', err);
      });
    }, this.tickIntervalMs);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
